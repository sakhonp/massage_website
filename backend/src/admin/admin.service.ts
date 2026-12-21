import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { AnnulePar, ModePaiement, MoyenPaiement, Prisma, StatutAbonnement, StatutBonCadeau, StatutReservation } from '@prisma/client';
import { DateTime } from 'luxon';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';
import { localDayBounds, localToUtc, parseHeure, toLocalParts } from '../common/time';
import { ContexteRequete, JournalService } from '../auth/journal.service';
import { genererFacturePdf } from '../factures/facture-pdf';
import { ConfirmationService } from '../paiements/confirmation.service';
import { StripeService } from '../paiements/stripe.service';
import { PlanningService } from '../planning/planning.service';
import { lockPlanning, PrismaService } from '../prisma/prisma.service';

/** « 16/12/2026 16:00 → 18:00 » ou « 16/12/2026 11:00 → 20/12/2026 19:30 » */
function libelleBlocage(b: { dateDebut: string; heureDebut: string; dateFin: string; heureFin: string }): string {
  const fr = (iso: string) => iso.split('-').reverse().join('/');
  return b.dateDebut === b.dateFin ? `${fr(b.dateDebut)} ${b.heureDebut} → ${b.heureFin}` : `${fr(b.dateDebut)} ${b.heureDebut} → ${fr(b.dateFin)} ${b.heureFin}`;
}

/** Nombre de séances passées à partir duquel un client est « régulier ». */
export const SEUIL_CLIENT_REGULIER = 3;

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly planning: PlanningService,
    private readonly confirmation: ConfirmationService,
    private readonly stripe: StripeService,
    private readonly journal: JournalService,
  ) {}

  async moi(adminId: string) {
    const a = await this.prisma.admin.findUniqueOrThrow({ where: { id: adminId } });
    return { email: a.email, nom: a.nom, totpActif: a.totpActif, cabinet: this.config.cabinetNom };
  }

  /** Séances passées (non annulées) par client : sert au badge « client régulier ». */
  private async seancesParClient(clientIds: string[], now = new Date()) {
    if (clientIds.length === 0) return new Map<string, number>();
    const rows = await this.prisma.reservation.groupBy({
      by: ['clientId'],
      // prixTTCCents > 0 : les passages « achat de bon cadeau » ne comptent pas comme des séances.
      where: { clientId: { in: clientIds }, statut: { not: StatutReservation.ANNULEE }, debut: { lt: now }, prixTTCCents: { gt: 0 } },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.clientId, r._count._all]));
  }

  private async abonnementsActifs(clientIds: string[], now = new Date()) {
    if (clientIds.length === 0) return new Map<string, { reference: string; minutesRestantes: number }>();
    const abos = await this.prisma.abonnement.findMany({
      where: { clientId: { in: clientIds }, statut: StatutAbonnement.ACTIF, dateExpiration: { gt: now } },
      select: { clientId: true, reference: true, minutesRestantes: true },
    });
    return new Map(abos.map((a) => [a.clientId, { reference: a.reference, minutesRestantes: a.minutesRestantes }]));
  }

  async planningPeriode(du: string, au: string, inclureAnnulees: boolean) {
    const zone = this.planning.zone;
    const start = localDayBounds(du, zone).start;
    const end = localDayBounds(au, zone).end;
    if (end <= start) throw new BadRequestException('Période invalide');
    if (end.getTime() - start.getTime() > 93 * 24 * 3600_000) throw new BadRequestException('Période limitée à 3 mois');

    const [reservations, blocages] = await Promise.all([
      this.prisma.reservation.findMany({
        where: { debut: { lt: end }, finBlocage: { gt: start }, ...(inclureAnnulees ? {} : { statut: { not: StatutReservation.ANNULEE } }) },
        include: { client: { select: { id: true, email: true } } },
        orderBy: { debut: 'asc' },
      }),
      this.prisma.creneauBloque.findMany({ where: { debut: { lt: end }, fin: { gt: start } }, orderBy: { debut: 'asc' } }),
    ]);
    const ids = [...new Set(reservations.map((r) => r.clientId))];
    const [seances, abos] = await Promise.all([this.seancesParClient(ids), this.abonnementsActifs(ids)]);
    const now = new Date();
    return {
      reservations: reservations.map((r) => {
        const n = seances.get(r.clientId) ?? 0;
        return {
          reference: r.reference,
          ...toLocalParts(r.debut, zone),
          heureFin: toLocalParts(r.fin, zone).heure,
          debut: r.debut,
          fin: r.fin,
          finBlocage: r.finBlocage,
          soin: r.soinNom,
          dureeMinutes: r.dureeSoinMinutes,
          statut: r.statut,
          paiementExpire: r.statut === StatutReservation.EN_ATTENTE && !!r.expireLe && r.expireLe <= now,
          modePaiement: r.modePaiement,
          prixTTCCents: r.prixTTCCents,
          montantBonCents: r.montantBonCents,
          resteAPayerCents: r.resteAPayerCents,
          minutesAbonnement: r.minutesAbonnement,
          client: {
            id: r.client.id,
            nom: r.contactNom,
            email: r.client.email,
            telephone: r.contactTelephone,
            seances: n,
            regulier: n >= SEUIL_CLIENT_REGULIER,
            abonnement: abos.get(r.clientId) ?? null,
          },
        };
      }),
      blocages: blocages.map((b) => ({
        id: b.id,
        motif: b.motif,
        debut: b.debut,
        fin: b.fin,
        ...toLocalParts(b.debut, zone),
        dateFin: toLocalParts(b.fin, zone).date,
        heureFin: toLocalParts(b.fin, zone).heure,
      })),
    };
  }

  async tableauDeBord() {
    const zone = this.planning.zone;
    const aujourdhui = DateTime.now().setZone(zone);
    const jour = aujourdhui.toFormat('yyyy-LL-dd');
    const debutMois = aujourdhui.startOf('month').toUTC().toJSDate();
    const finMois = aujourdhui.endOf('month').toUTC().toJSDate();

    const [planning, aEncaisser, abonnementsEnAttente, recettesMois, prochains] = await Promise.all([
      this.planningPeriode(jour, jour, false),
      this.prisma.reservation.aggregate({
        where: { statut: StatutReservation.EN_ATTENTE, modePaiement: ModePaiement.SUR_PLACE, ...this.bornesJour(jour) },
        _sum: { resteAPayerCents: true },
        _count: { _all: true },
      }),
      this.prisma.abonnement.count({ where: { statut: StatutAbonnement.EN_ATTENTE } }),
      this.prisma.facture.aggregate({ where: { createdAt: { gte: debutMois, lte: finMois } }, _sum: { montantTTCCents: true }, _count: { _all: true } }),
      this.prisma.reservation.count({ where: { statut: { not: StatutReservation.ANNULEE }, debut: { gt: new Date(), lt: aujourdhui.plus({ days: 7 }).toJSDate() } } }),
    ]);
    return {
      date: jour,
      rendezVousDuJour: planning.reservations,
      blocagesDuJour: planning.blocages,
      aEncaisserAujourdhui: { nombre: aEncaisser._count._all, totalCents: aEncaisser._sum.resteAPayerCents ?? 0 },
      abonnementsEnAttente,
      recettesDuMois: { nombre: recettesMois._count._all, totalCents: recettesMois._sum.montantTTCCents ?? 0 },
      rendezVousSeptJours: prochains,
    };
  }

  private bornesJour(jour: string) {
    const { start, end } = localDayBounds(jour, this.planning.zone);
    return { debut: { gte: start, lt: end } };
  }

  async detailReservation(reference: string) {
    const r = await this.prisma.reservation.findUnique({
      where: { reference },
      include: {
        client: true,
        utilisationsBon: { include: { bonCadeau: { select: { code: true, referenceAchat: true } } } },
        utilisationsAbonnement: { include: { abonnement: { select: { reference: true, minutesRestantes: true } } } },
        paiements: true,
        factures: true,
      },
    });
    if (!r) throw new NotFoundException('Réservation introuvable');
    return { ...r, ...toLocalParts(r.debut, this.planning.zone) };
  }

  async validerPaiementSurPlace(reference: string, adminId: string, ctx: ContexteRequete) {
    return this.prisma.transaction(async (tx) => {
      const r = await tx.reservation.findUnique({ where: { reference }, include: { client: true } });
      if (!r) throw new NotFoundException('Réservation introuvable');
      if (r.modePaiement !== ModePaiement.SUR_PLACE) throw new BadRequestException("Cette réservation n'est pas en paiement sur place");
      if (r.statut === StatutReservation.PAYE) throw new ConflictException('Paiement déjà validé');
      if (r.statut !== StatutReservation.EN_ATTENTE) throw new BadRequestException('Réservation annulée');
      await this.confirmation.confirmerReservation(tx, r, { moyen: MoyenPaiement.SUR_PLACE, adminId });
      await this.journal.ajouter(
        r.minutesAbonnement > 0
          ? { adminId, action: 'SEANCE_ABONNEMENT_VALIDEE', cible: reference, details: { minutes: r.minutesAbonnement }, ctx }
          : { adminId, action: 'ENCAISSEMENT_SEANCE', cible: reference, details: { montantCents: r.resteAPayerCents }, ctx },
        tx,
      );
      return tx.reservation.findUniqueOrThrow({ where: { id: r.id }, include: { factures: true } });
    });
  }

  async annuler(reference: string, adminId: string, ctx: ContexteRequete) {
    const r = await this.prisma.transaction(async (tx) => {
      const r = await tx.reservation.findUnique({ where: { reference }, include: { client: true } });
      if (!r) throw new NotFoundException('Réservation introuvable');
      if (!(await this.confirmation.annulerReservation(tx, r, AnnulePar.ADMIN))) throw new ConflictException('Déjà annulée');
      await this.journal.ajouter({ adminId, action: 'ANNULATION_RDV', cible: reference, details: { client: r.contactNom, statutAvant: r.statut }, ctx }, tx);
      return r;
    });
    if (r.stripeSessionId && r.statut === StatutReservation.EN_ATTENTE) await this.stripe.expirerSession(r.stripeSessionId);
    return { reference, statut: StatutReservation.ANNULEE };
  }

  async creerBlocage(adminId: string, b: { dateDebut: string; heureDebut: string; dateFin: string; heureFin: string; motif?: string }, ctx: ContexteRequete) {
    const zone = this.planning.zone;
    const debut = localToUtc(b.dateDebut, parseHeure(b.heureDebut), zone);
    const fin = localToUtc(b.dateFin, parseHeure(b.heureFin), zone);
    if (fin <= debut) throw new BadRequestException('La fin doit être après le début');

    return this.prisma.transaction(async (tx) => {
      await lockPlanning(tx);
      const conflits = await tx.reservation.findMany({
        where: { AND: [PlanningService.filtreReservationActive(new Date()), { debut: { lt: fin }, finBlocage: { gt: debut } }] },
        select: { reference: true },
      });
      if (conflits.length > 0) {
        throw new ConflictException({ message: 'Des rendez-vous existent sur cette période : annulez-les ou déplacez-les d’abord', reservations: conflits.map((c) => c.reference) });
      }
      const blocage = await tx.creneauBloque.create({ data: { debut, fin, motif: b.motif, adminId } });
      await this.journal.ajouter({ adminId, action: 'BLOCAGE_CREE', cible: libelleBlocage(b), details: { id: blocage.id, motif: b.motif }, ctx }, tx);
      return blocage;
    });
  }

  async listerBlocages(du: string, au: string) {
    const zone = this.planning.zone;
    return this.prisma.creneauBloque.findMany({
      where: { debut: { lt: localDayBounds(au, zone).end }, fin: { gt: localDayBounds(du, zone).start } },
      orderBy: { debut: 'asc' },
    });
  }

  async supprimerBlocage(id: string, adminId: string, ctx: ContexteRequete) {
    const b = await this.prisma.creneauBloque.findUnique({ where: { id } });
    if (!b) throw new NotFoundException('Blocage introuvable');
    await this.prisma.creneauBloque.delete({ where: { id } });
    const d = toLocalParts(b.debut, this.planning.zone);
    const f = toLocalParts(b.fin, this.planning.zone);
    await this.journal.ajouter({
      adminId,
      action: 'BLOCAGE_SUPPRIME',
      cible: libelleBlocage({ dateDebut: d.date, heureDebut: d.heure, dateFin: f.date, heureFin: f.heure }),
      details: { id, motif: b.motif },
      ctx,
    });
    return { supprime: true };
  }

  // ─── Clients ────────────────────────────────────────────────────────────

  async clients(recherche: string | undefined, page: number) {
    const q = recherche?.trim();
    const where: Prisma.ClientWhereInput = q ? { OR: [{ nom: { contains: q } }, { email: { contains: q } }, { telephone: { contains: q } }] } : {};
    const [total, clients] = await Promise.all([
      this.prisma.client.count({ where }),
      this.prisma.client.findMany({ where, orderBy: { updatedAt: 'desc' }, skip: (page - 1) * 50, take: 50 }),
    ]);
    const ids = clients.map((c) => c.id);
    const now = new Date();
    const [seances, abos, prochains, depenses] = await Promise.all([
      this.seancesParClient(ids, now),
      this.abonnementsActifs(ids, now),
      this.prisma.reservation.groupBy({
        by: ['clientId'],
        where: { clientId: { in: ids }, statut: { not: StatutReservation.ANNULEE }, debut: { gte: now } },
        _min: { debut: true },
      }),
      this.prisma.facture.groupBy({ by: ['clientEmail'], where: { clientEmail: { in: clients.map((c) => c.email) } }, _sum: { montantTTCCents: true } }),
    ]);
    const prochain = new Map(prochains.map((p) => [p.clientId, p._min.debut]));
    const depense = new Map(depenses.map((d) => [d.clientEmail, d._sum.montantTTCCents ?? 0]));
    return {
      total,
      page,
      items: clients.map((c) => {
        const n = seances.get(c.id) ?? 0;
        return {
          id: c.id,
          nom: c.nom,
          email: c.email,
          telephone: c.telephone,
          newsletter: c.newsletterOptIn,
          seances: n,
          regulier: n >= SEUIL_CLIENT_REGULIER,
          prochainRdv: prochain.get(c.id) ?? null,
          totalEncaisseCents: depense.get(c.email) ?? 0,
          abonnement: abos.get(c.id) ?? null,
          clientDepuis: c.createdAt,
        };
      }),
    };
  }

  async client(id: string) {
    const c = await this.prisma.client.findUnique({
      where: { id },
      include: {
        reservations: { orderBy: { debut: 'desc' }, take: 100 },
        abonnements: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!c) throw new NotFoundException('Client introuvable');
    const [factures, bonsAchetes] = await Promise.all([
      this.prisma.facture.findMany({ where: { clientEmail: c.email }, orderBy: { createdAt: 'desc' }, take: 100 }),
      this.prisma.bonCadeau.findMany({ where: { acheteurEmail: c.email }, orderBy: { createdAt: 'desc' } }),
    ]);
    const zone = this.planning.zone;
    const seances = c.reservations.filter((r) => r.statut !== StatutReservation.ANNULEE && r.debut < new Date()).length;
    return {
      id: c.id,
      nom: c.nom,
      email: c.email,
      telephone: c.telephone,
      newsletter: c.newsletterOptIn,
      clientDepuis: c.createdAt,
      seances,
      regulier: seances >= SEUIL_CLIENT_REGULIER,
      reservations: c.reservations.map((r) => ({ reference: r.reference, soin: r.soinNom, ...toLocalParts(r.debut, zone), statut: r.statut, resteAPayerCents: r.resteAPayerCents, minutesAbonnement: r.minutesAbonnement })),
      abonnements: c.abonnements.map((a) => ({ reference: a.reference, formule: a.formuleNom, statut: a.statut, minutesRestantes: a.minutesRestantes, minutesTotal: a.minutesTotal, dateExpiration: a.dateExpiration })),
      factures: factures.map((f) => ({ id: f.id, numero: f.numero, libelle: f.libelle, montantCents: f.montantTTCCents, date: f.createdAt })),
      bonsAchetes: bonsAchetes.map((b) => ({ referenceAchat: b.referenceAchat, montantCents: b.montantInitialCents, statut: b.statut, destinataire: b.destinataireNom })),
    };
  }

  // ─── Factures, bons ─────────────────────────────────────────────────────

  async factures(annee: number | undefined, page: number) {
    const where: Prisma.FactureWhereInput = annee ? { annee } : {};
    const [total, items] = await Promise.all([
      this.prisma.facture.count({ where }),
      this.prisma.facture.findMany({
        where,
        orderBy: [{ annee: 'desc' }, { sequence: 'desc' }],
        skip: (page - 1) * 50,
        take: 50,
        include: { paiement: { select: { moyen: true } }, reservation: { select: { reference: true } }, bonCadeau: { select: { referenceAchat: true } }, abonnement: { select: { reference: true } } },
      }),
    ]);
    return { total, page, items };
  }

  async facturePdf(id: string) {
    const f = await this.prisma.facture.findUnique({ where: { id }, include: { paiement: { select: { moyen: true } } } });
    if (!f) throw new NotFoundException('Facture introuvable');
    const pdf = await genererFacturePdf(f, {
      nom: this.config.cabinetNom,
      adresse: this.config.cabinetAdresse,
      siret: this.config.cabinetSiret,
      tvaIntra: this.config.cabinetTvaIntra,
      email: this.config.cabinetEmail,
      telephone: this.config.cabinetTelephone,
      timezone: this.config.cabinetTimezone,
    });
    return { numero: f.numero, pdf };
  }

  async bonsCadeaux(statut: StatutBonCadeau | undefined, page: number) {
    const where: Prisma.BonCadeauWhereInput = statut ? { statut } : { statut: { not: StatutBonCadeau.ANNULE } };
    const [total, items] = await Promise.all([
      this.prisma.bonCadeau.count({ where }),
      this.prisma.bonCadeau.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 50, take: 50 }),
    ]);
    return { total, page, items };
  }

  async bonCadeau(id: string) {
    const bon = await this.prisma.bonCadeau.findUnique({
      where: { id },
      include: {
        utilisations: { include: { reservation: { select: { reference: true, debut: true, statut: true } } }, orderBy: { createdAt: 'asc' } },
        factures: true,
      },
    });
    if (!bon) throw new NotFoundException('Bon cadeau introuvable');
    return bon;
  }

  // ─── Journaux de sécurité ───────────────────────────────────────────────

  async journalConnexions(page: number) {
    const [total, items] = await Promise.all([
      this.prisma.connexionAdmin.count(),
      this.prisma.connexionAdmin.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * 50, take: 50 }),
    ]);
    return { total, page, items };
  }

  async journalActions(page: number) {
    const [total, items] = await Promise.all([
      this.prisma.journalAction.count(),
      this.prisma.journalAction.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * 50, take: 50, include: { admin: { select: { email: true } } } }),
    ]);
    return { total, page, items };
  }
}
