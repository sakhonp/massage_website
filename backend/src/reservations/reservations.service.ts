import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { AnnulePar, ModePaiement, MoyenPaiement, Reservation, StatutReservation } from '@prisma/client';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';
import { genererReferenceReservation } from '../common/codes';
import { addMinutes, toLocalParts } from '../common/time';
import { AbonnementsService } from '../abonnements/abonnements.service';
import { BonsCadeauxService } from '../bons-cadeaux/bons-cadeaux.service';
import { OutboxService } from '../emails/outbox.service';
import { ConfirmationService } from '../paiements/confirmation.service';
import { StripeService } from '../paiements/stripe.service';
import { estPassage } from '../planning/passage';
import { PlanningService } from '../planning/planning.service';
import { lockPlanning, PrismaService, Tx } from '../prisma/prisma.service';
import { CreerReservationDto, DeplacerReservationDto } from './dto';

/** Vue publique d'une réservation : uniquement ce dont le client a besoin. */
export function vueClient(r: Reservation, zone: string) {
  const { date, heure } = toLocalParts(r.debut, zone);
  return {
    reference: r.reference,
    soin: r.soinNom,
    dureeMinutes: r.dureeSoinMinutes,
    date,
    heure,
    debut: r.debut.toISOString(),
    fin: r.fin.toISOString(),
    statut: r.statut,
    modePaiement: r.modePaiement,
    prixTTCCents: r.prixTTCCents,
    montantBonCents: r.montantBonCents,
    minutesAbonnement: r.minutesAbonnement,
    resteAPayerCents: r.resteAPayerCents,
    nom: r.contactNom,
  };
}

@Injectable()
export class ReservationsService {
  private readonly logger = new Logger(ReservationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly planning: PlanningService,
    private readonly bons: BonsCadeauxService,
    private readonly confirmation: ConfirmationService,
    private readonly outbox: OutboxService,
    private readonly stripe: StripeService,
    private readonly abonnements: AbonnementsService,
  ) {}

  private async genererReferenceUnique(tx: Tx): Promise<string> {
    for (let i = 0; i < 10; i++) {
      const ref = genererReferenceReservation();
      if (!(await tx.reservation.findUnique({ where: { reference: ref }, select: { id: true } }))) return ref;
    }
    throw new Error('Impossible de générer une référence unique');
  }

  async creer(dto: CreerReservationDto) {
    const now = new Date();
    let enLigne = dto.modePaiement === ModePaiement.EN_LIGNE;
    if (enLigne && !this.config.reservationPaiementEnLigne) {
      throw new BadRequestException('Le paiement se fait uniquement au cabinet');
    }
    if (dto.referenceAbonnement && dto.codeCadeau) {
      throw new BadRequestException('Un abonnement et un bon cadeau ne peuvent pas être utilisés sur la même séance');
    }
    // Une séance d'abonnement n'a rien à payer en ligne : elle est validée au salon.
    if (dto.referenceAbonnement) enLigne = false;

    const resultat = await this.prisma.transaction(async (tx) => {
      // 1. Verrou planning : les réservations concurrentes passent l'une après l'autre.
      await lockPlanning(tx);
      const soin = await this.planning.getSoinActif(tx, dto.soinId);
      if (estPassage(soin) && (dto.codeCadeau || dto.referenceAbonnement)) {
        throw new BadRequestException("Un passage pour l'achat d'un bon cadeau ne peut pas être réglé par bon cadeau ou abonnement");
      }
      // 2. Le créneau est-il (encore) libre ? Vérification sous verrou = fiable.
      const creneau = await this.planning.verifierCreneau(tx, { date: dto.date, heure: dto.heure, soin, now });

      // 3a. Abonnement éventuel : vérifié sous verrou ; la séance entière est couverte.
      let abonnementId: string | undefined;
      if (dto.referenceAbonnement) {
        const v = await this.abonnements.verifier(tx, {
          reference: dto.referenceAbonnement,
          email: dto.email,
          minutesSoin: soin.dureeMinutes,
          dateSoin: creneau.debut,
          verrouiller: true,
          now,
        });
        if (!v.valide) {
          throw new BadRequestException({
            message: "Abonnement non utilisable pour cette séance",
            raison: v.raison,
            minutesRestantes: v.raison === 'SOLDE_INSUFFISANT' ? v.minutesDisponibles : undefined,
          });
        }
        abonnementId = v.abonnement.id;
      }

      // 3b. Bon cadeau éventuel : vérifié et mis de côté sous verrou du bon.
      let montantBonCents = 0;
      let bonId: string | undefined;
      if (dto.codeCadeau) {
        const v = await this.bons.verifier(tx, dto.codeCadeau, soin.prixTTCCents, now, true);
        if (!v.valide) throw new BadRequestException({ message: 'Bon cadeau non utilisable', raison: v.raison });
        montantBonCents = v.montantUtilisableCents;
        bonId = v.bon.id;
      }
      const resteAPayerCents = abonnementId ? 0 : soin.prixTTCCents - montantBonCents;
      // Entièrement couvert par un bon : confirmé tout de suite. Une séance d'abonnement
      // reste EN_ATTENTE jusqu'à sa validation au salon (les minutes sont alors déduites).
      const payeParBon = !abonnementId && resteAPayerCents === 0;

      // 4. Client : créé ou mis à jour (l'opt-in newsletter n'est jamais retiré ici).
      const client = await tx.client.upsert({
        where: { email: dto.email },
        create: { email: dto.email, nom: dto.nom, telephone: dto.telephone, newsletterOptIn: dto.newsletterOptIn },
        update: { nom: dto.nom, telephone: dto.telephone, ...(dto.newsletterOptIn ? { newsletterOptIn: true } : {}) },
      });

      const reservation = await tx.reservation.create({
        data: {
          reference: await this.genererReferenceUnique(tx),
          clientId: client.id,
          soinId: soin.id,
          soinNom: soin.nom,
          dureeSoinMinutes: soin.dureeMinutes,
          battementMinutes: creneau.battementMinutes,
          debut: creneau.debut,
          fin: creneau.fin,
          finBlocage: creneau.finBlocage,
          contactNom: dto.nom,
          contactTelephone: dto.telephone,
          prixTTCCents: soin.prixTTCCents,
          montantBonCents,
          minutesAbonnement: abonnementId ? soin.dureeMinutes : 0,
          resteAPayerCents,
          // Entièrement payé par bon : pas de paiement en ligne nécessaire.
          modePaiement: payeParBon || !enLigne ? ModePaiement.SUR_PLACE : ModePaiement.EN_LIGNE,
          // Paiement en ligne : créneau bloqué seulement pendant le délai de paiement
          // (+ marge pour un webhook en retard). Valeur provisoire, précisée après Stripe.
          expireLe: enLigne && !payeParBon ? addMinutes(now, this.config.paiementEnLigneTimeoutMinutes + 15) : null,
        },
        include: { client: true },
      });
      if (bonId) await this.bons.reserver(tx, bonId, reservation.id, montantBonCents);
      await this.outbox.notifierPraticien(tx, 'PRATICIEN_RESERVATION', { reservationId: reservation.id, evenement: 'NOUVELLE' });
      if (abonnementId) await this.abonnements.reserver(tx, abonnementId, reservation.id, soin.dureeMinutes);

      if (payeParBon) {
        await this.confirmation.confirmerReservation(tx, reservation, { moyen: MoyenPaiement.BON_CADEAU, now });
        await this.outbox.enqueue(tx, 'RESERVATION_CONFIRMEE', client.email, { reservationId: reservation.id });
      } else if (!enLigne) {
        // Paiement sur place : RDV confirmé, paiement EN_ATTENTE jusqu'à l'encaissement.
        await this.outbox.enqueue(tx, 'RESERVATION_CONFIRMEE', client.email, { reservationId: reservation.id });
      }
      return { reservation, payeParBon };
    });

    const { reservation, payeParBon } = resultat;
    if (!enLigne || payeParBon) {
      const r = await this.prisma.reservation.findUniqueOrThrow({ where: { id: reservation.id } });
      return { reservation: vueClient(r, this.planning.zone), checkoutUrl: null };
    }

    // 5. Paiement en ligne : création de la session Stripe HORS transaction (appel réseau).
    try {
      const expireLe = addMinutes(new Date(), this.config.paiementEnLigneTimeoutMinutes);
      const session = await this.stripe.creerCheckout({
        type: 'reservation',
        id: reservation.id,
        reference: reservation.reference,
        libelle: `${reservation.soinNom} - ${reservation.reference}`,
        montantCents: reservation.resteAPayerCents,
        email: reservation.client.email,
        expireLe,
        retourPath: `/commander/paiement?ref=${reservation.reference}`,
      });
      const r = await this.prisma.reservation.update({
        where: { id: reservation.id },
        data: { stripeSessionId: session.id, expireLe: addMinutes(expireLe, 15) },
      });
      return { reservation: vueClient(r, this.planning.zone), checkoutUrl: session.url };
    } catch (e) {
      this.logger.error(`Création du paiement Stripe impossible pour ${reservation.reference} : ${(e as Error).message}`);
      await this.prisma.transaction((tx) => this.confirmation.annulerReservation(tx, reservation, AnnulePar.SYSTEME));
      throw new BadRequestException('Le paiement en ligne est momentanément indisponible. Réessayez ou choisissez le paiement sur place.');
    }
  }

  /** Accès au dossier : référence + email. Message identique quel que soit l'échec. */
  async verifierAcces(reference: string, email: string): Promise<Reservation> {
    const r = await this.prisma.reservation.findUnique({ where: { reference }, include: { client: true } });
    if (!r || r.client.email !== email) throw new UnauthorizedException('Référence ou adresse email incorrecte');
    return r;
  }

  async getParId(id: string) {
    const r = await this.prisma.reservation.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('Réservation introuvable');
    return r;
  }

  private verifierModifiable(r: Reservation, now: Date) {
    if (r.statut === StatutReservation.ANNULEE) throw new BadRequestException('Cette réservation est annulée');
    const limite = new Date(r.debut.getTime() - this.config.delaiModificationHeures * 3600_000);
    if (now > limite) {
      throw new ForbiddenException(`Modification impossible moins de ${this.config.delaiModificationHeures} h avant le rendez-vous. Contactez le cabinet.`);
    }
  }

  async creneauxPourDeplacement(reservationId: string, date: string) {
    const r = await this.getParId(reservationId);
    const soin = await this.prisma.soin.findUniqueOrThrow({ where: { id: r.soinId } });
    // Même durée de soin que la réservation (le catalogue a pu changer depuis).
    const creneaux = await this.planning.creneauxDisponibles(date, { ...soin, dureeMinutes: r.dureeSoinMinutes }, { excludeReservationId: r.id });
    return creneaux.map((c) => ({ heure: c.heure, debut: c.debut.toISOString() }));
  }

  async deplacer(reservationId: string, dto: DeplacerReservationDto) {
    const now = new Date();
    const r = await this.prisma.transaction(async (tx) => {
      await lockPlanning(tx);
      const r = await tx.reservation.findUniqueOrThrow({ where: { id: reservationId }, include: { client: true, soin: true } });
      this.verifierModifiable(r, now);
      if (r.expireLe && r.expireLe <= now) throw new BadRequestException('Le délai de paiement de cette réservation est dépassé');

      // Durée du soin inchangée ; battement recalculé selon le jour du NOUVEAU créneau.
      const creneau = await this.planning.verifierCreneau(tx, {
        date: dto.date,
        heure: dto.heure,
        soin: { ...r.soin, dureeMinutes: r.dureeSoinMinutes },
        excludeReservationId: r.id,
        now,
      });
      if (r.minutesAbonnement > 0) {
        const u = await tx.utilisationAbonnement.findFirst({ where: { reservationId: r.id, statut: { in: ['RESERVEE', 'DEBITEE'] } }, include: { abonnement: true } });
        if (u?.abonnement.dateExpiration && u.abonnement.dateExpiration <= creneau.debut) {
          throw new BadRequestException("Ce créneau est après la date d'expiration de votre abonnement");
        }
      }
      const maj = await tx.reservation.update({
        where: { id: r.id },
        data: { debut: creneau.debut, fin: creneau.fin, finBlocage: creneau.finBlocage, battementMinutes: creneau.battementMinutes },
      });
      await this.outbox.enqueue(tx, 'RESERVATION_DEPLACEE', r.client.email, { reservationId: r.id });
      await this.outbox.notifierPraticien(tx, 'PRATICIEN_RESERVATION', { reservationId: r.id, evenement: 'DEPLACEE' });
      return maj;
    });
    return vueClient(r, this.planning.zone);
  }

  async annulerParClient(reservationId: string) {
    const now = new Date();
    const r = await this.prisma.transaction(async (tx) => {
      const r = await tx.reservation.findUniqueOrThrow({ where: { id: reservationId }, include: { client: true } });
      this.verifierModifiable(r, now);
      if (await this.confirmation.annulerReservation(tx, r, AnnulePar.CLIENT, now)) {
        await this.outbox.notifierPraticien(tx, 'PRATICIEN_RESERVATION', { reservationId: r.id, evenement: 'ANNULEE' });
      }
      return tx.reservation.findUniqueOrThrow({ where: { id: r.id } });
    });
    if (r.stripeSessionId) await this.stripe.expirerSession(r.stripeSessionId);
    return vueClient(r, this.planning.zone);
  }

  /** Statut après retour de Stripe (page de succès). Ne déclenche rien : lecture seule. */
  async statutParSession(sessionId: string) {
    const r = await this.prisma.reservation.findUnique({ where: { stripeSessionId: sessionId } });
    if (!r) throw new NotFoundException('Paiement introuvable');
    return { reference: r.reference, statut: r.statut };
  }
}
