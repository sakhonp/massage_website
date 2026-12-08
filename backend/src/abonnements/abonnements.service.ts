import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Abonnement, MoyenPaiement, Prisma, StatutAbonnement, StatutUtilisationAbonnement } from '@prisma/client';
import { DateTime } from 'luxon';
import { randomInt } from 'node:crypto';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';
import { OutboxService } from '../emails/outbox.service';
import { FacturesService } from '../factures/factures.service';
import { PrismaService, Tx } from '../prisma/prisma.service';

type Db = PrismaService | Tx;

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function genererReferenceAbonnement(): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(0, ALPHABET.length)];
  return `ABO-${s}`;
}

export type RaisonAbonnement = 'INVALIDE' | 'NON_ACTIF' | 'EXPIRE' | 'SOLDE_INSUFFISANT';

export async function lockAbonnement(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM Abonnement WHERE id = ${id} FOR UPDATE`;
}

/**
 * Abonnements annuels payés au salon.
 *
 * - Souscription en ligne → EN_ATTENTE (inutilisable) ; l'admin valide
 *   l'encaissement → ACTIF pour `validiteMois`, facture et email.
 * - Utilisation : à la réservation, la durée du soin est décomptée
 *   immédiatement (l'abonnement est déjà payé), sous verrou de la ligne.
 * - Annulation de la réservation : minutes recréditées.
 */
@Injectable()
export class AbonnementsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly factures: FacturesService,
    private readonly outbox: OutboxService,
  ) {}

  formules() {
    return this.prisma.formuleAbonnement.findMany({ where: { actif: true }, orderBy: { ordre: 'asc' } });
  }

  async souscrire(dto: { formuleId: number; nom: string; email: string; telephone: string; newsletterOptIn?: boolean }) {
    return this.prisma.transaction(async (tx) => {
      const formule = await tx.formuleAbonnement.findFirst({ where: { id: dto.formuleId, actif: true } });
      if (!formule) throw new NotFoundException('Formule introuvable');
      const client = await tx.client.upsert({
        where: { email: dto.email },
        create: { email: dto.email, nom: dto.nom, telephone: dto.telephone, newsletterOptIn: !!dto.newsletterOptIn },
        update: { nom: dto.nom, telephone: dto.telephone, ...(dto.newsletterOptIn ? { newsletterOptIn: true } : {}) },
      });
      let reference = genererReferenceAbonnement();
      for (let i = 0; i < 10 && (await tx.abonnement.findUnique({ where: { reference } })); i++) reference = genererReferenceAbonnement();

      const abo = await tx.abonnement.create({
        data: {
          reference,
          formuleId: formule.id,
          formuleNom: formule.nom,
          minutesTotal: formule.minutes,
          minutesRestantes: formule.minutes,
          prixTTCCents: formule.prixTTCCents,
          clientId: client.id,
          titulaireNom: dto.nom,
          titulaireTelephone: dto.telephone,
        },
      });
      await this.outbox.enqueue(tx, 'ABONNEMENT_DEMANDE', client.email, { abonnementId: abo.id });
      await this.outbox.notifierPraticien(tx, 'PRATICIEN_ABONNEMENT', { abonnementId: abo.id });
      return abo;
    });
  }

  /**
   * Vérifie qu'un abonnement est utilisable par ce client pour ce soin.
   * `verrouiller` : à appeler dans la transaction de réservation.
   */
  async verifier(
    db: Db,
    args: { reference: string; email: string; minutesSoin?: number; dateSoin?: Date; verrouiller?: boolean; now?: Date },
  ): Promise<{ valide: true; abonnement: Abonnement } | { valide: false; raison: RaisonAbonnement; abonnement?: Abonnement }> {
    const reference = args.reference.trim().toUpperCase();
    let abo = await db.abonnement.findUnique({ where: { reference }, include: { client: { select: { email: true } } } });
    // Référence inconnue ou email différent : même réponse (pas de fuite d'information).
    if (!abo || abo.client.email !== args.email) return { valide: false, raison: 'INVALIDE' };
    if (args.verrouiller) {
      await lockAbonnement(db as Tx, abo.id);
      abo = (await db.abonnement.findUnique({ where: { id: abo.id }, include: { client: { select: { email: true } } } }))!;
    }
    if (abo.statut !== StatutAbonnement.ACTIF) return { valide: false, raison: 'NON_ACTIF', abonnement: abo };
    const limite = args.dateSoin ?? args.now ?? new Date();
    if (!abo.dateExpiration || abo.dateExpiration <= limite) return { valide: false, raison: 'EXPIRE', abonnement: abo };
    if (args.minutesSoin !== undefined && abo.minutesRestantes < args.minutesSoin) {
      return { valide: false, raison: 'SOLDE_INSUFFISANT', abonnement: abo };
    }
    return { valide: true, abonnement: abo };
  }

  /** Décompte les minutes (sous verrou, dans la transaction de réservation). */
  async debiter(tx: Tx, abonnementId: string, reservationId: string, minutes: number) {
    const res = await tx.abonnement.updateMany({
      where: { id: abonnementId, statut: StatutAbonnement.ACTIF, minutesRestantes: { gte: minutes } },
      data: { minutesRestantes: { decrement: minutes } },
    });
    if (res.count !== 1) throw new ConflictException({ message: "Solde d'heures insuffisant", raison: 'SOLDE_INSUFFISANT' });
    await tx.utilisationAbonnement.create({ data: { abonnementId, reservationId, minutes } });
  }

  /** Réservation annulée : rend les minutes décomptées. */
  async recrediter(tx: Tx, reservationId: string, now = new Date()) {
    const utilisations = await tx.utilisationAbonnement.findMany({ where: { reservationId, statut: StatutUtilisationAbonnement.DEBITEE } });
    for (const u of utilisations) {
      await lockAbonnement(tx, u.abonnementId);
      await tx.abonnement.update({ where: { id: u.abonnementId }, data: { minutesRestantes: { increment: u.minutes } } });
      await tx.utilisationAbonnement.update({ where: { id: u.id }, data: { statut: StatutUtilisationAbonnement.RECREDITEE, recrediteLe: now } });
    }
  }

  /** Encaissement au salon validé par l'admin : activation pour 1 an, facture, emails. */
  async validerPaiement(reference: string, adminId: string, now = new Date()) {
    return this.prisma.transaction(async (tx) => {
      const abo = await tx.abonnement.findUnique({ where: { reference }, include: { client: true, formule: true } });
      if (!abo) throw new NotFoundException('Abonnement introuvable');
      await lockAbonnement(tx, abo.id);
      const dateExpiration = DateTime.fromJSDate(now, { zone: this.config.cabinetTimezone })
        .plus({ months: abo.formule.validiteMois })
        .endOf('day')
        .toJSDate();
      const maj = await tx.abonnement.updateMany({
        where: { id: abo.id, statut: StatutAbonnement.EN_ATTENTE },
        data: { statut: StatutAbonnement.ACTIF, dateActivation: now, dateExpiration },
      });
      if (maj.count !== 1) {
        throw new ConflictException(abo.statut === StatutAbonnement.ACTIF ? 'Abonnement déjà activé' : 'Abonnement annulé');
      }
      const paiement = await tx.paiement.create({
        data: { moyen: MoyenPaiement.SUR_PLACE, montantCents: abo.prixTTCCents, abonnementId: abo.id, valideParAdminId: adminId },
      });
      const facture = await this.factures.creer(tx, {
        paiementId: paiement.id,
        abonnementId: abo.id,
        libelle: `Abonnement ${abo.formuleNom} - ${abo.reference}`,
        clientNom: abo.titulaireNom,
        clientEmail: abo.client.email,
        prestationTTCCents: abo.prixTTCCents,
        deductionBonCents: 0,
        montantTTCCents: abo.prixTTCCents,
        date: now,
      });
      await this.outbox.enqueue(tx, 'ABONNEMENT_ACTIVE', abo.client.email, { abonnementId: abo.id });
      await this.outbox.enqueue(tx, 'FACTURE', abo.client.email, { factureId: facture.id });
      return tx.abonnement.findUniqueOrThrow({ where: { id: abo.id }, include: { factures: true } });
    });
  }

  async annuler(reference: string, now = new Date()) {
    const res = await this.prisma.abonnement.updateMany({
      where: { reference, statut: StatutAbonnement.EN_ATTENTE },
      data: { statut: StatutAbonnement.ANNULE, annuleLe: now },
    });
    if (res.count !== 1) {
      const existe = await this.prisma.abonnement.findUnique({ where: { reference } });
      if (!existe) throw new NotFoundException('Abonnement introuvable');
      throw new BadRequestException("Seul un abonnement en attente de paiement peut être annulé ici (un abonnement payé relève d'un remboursement manuel)");
    }
    return { reference, statut: StatutAbonnement.ANNULE };
  }

  async lister(statut: StatutAbonnement | undefined, page: number) {
    const where: Prisma.AbonnementWhereInput = statut ? { statut } : {};
    const [total, items] = await Promise.all([
      this.prisma.abonnement.count({ where }),
      this.prisma.abonnement.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * 50,
        take: 50,
        include: { client: { select: { email: true } } },
      }),
    ]);
    return { total, page, items };
  }

  async detail(reference: string) {
    const abo = await this.prisma.abonnement.findUnique({
      where: { reference },
      include: {
        client: true,
        utilisations: { include: { reservation: { select: { reference: true, debut: true, soinNom: true, statut: true } } }, orderBy: { createdAt: 'asc' } },
        paiements: true,
        factures: true,
      },
    });
    if (!abo) throw new NotFoundException('Abonnement introuvable');
    return abo;
  }
}
