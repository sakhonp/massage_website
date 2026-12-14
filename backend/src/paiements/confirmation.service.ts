import { Inject, Injectable } from '@nestjs/common';
import { AnnulePar, BonCadeau, Client, MoyenPaiement, ModePaiement, Reservation, StatutBonCadeau, StatutReservation } from '@prisma/client';
import { DateTime } from 'luxon';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';
import { genererCodeCadeau } from '../common/codes';
import { AbonnementsService } from '../abonnements/abonnements.service';
import { BonsCadeauxService } from '../bons-cadeaux/bons-cadeaux.service';
import { OutboxService } from '../emails/outbox.service';
import { FacturesService } from '../factures/factures.service';
import { Tx } from '../prisma/prisma.service';

/**
 * Transitions de statut liées à l'argent. Toutes ces méthodes s'exécutent DANS
 * une transaction fournie par l'appelant (webhook, admin, réservation 100 % bon),
 * pour que statut, débit des bons, paiement, facture et emails soient
 * enregistrés ensemble ou pas du tout.
 */
@Injectable()
export class ConfirmationService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly bons: BonsCadeauxService,
    private readonly factures: FacturesService,
    private readonly outbox: OutboxService,
    private readonly abonnements: AbonnementsService,
  ) {}

  /** Passe une réservation EN_ATTENTE à PAYE. Idempotent : sans effet si déjà payée. */
  async confirmerReservation(
    tx: Tx,
    reservation: Reservation & { client: Client },
    args: { moyen: MoyenPaiement; stripePaymentIntentId?: string; adminId?: string; now?: Date },
  ): Promise<'CONFIRMEE' | 'DEJA_PAYEE'> {
    if (reservation.statut === StatutReservation.PAYE) return 'DEJA_PAYEE';
    if (reservation.statut !== StatutReservation.EN_ATTENTE) {
      throw new Error(`Réservation ${reservation.reference} non confirmable (statut ${reservation.statut})`);
    }
    const now = args.now ?? new Date();

    // Transition atomique : protège contre deux confirmations concurrentes.
    const maj = await tx.reservation.updateMany({
      where: { id: reservation.id, statut: StatutReservation.EN_ATTENTE },
      data: { statut: StatutReservation.PAYE, payeLe: now, expireLe: null },
    });
    if (maj.count !== 1) return 'DEJA_PAYEE';

    await this.bons.debiter(tx, reservation.id, now);
    // Séance d'abonnement : c'est à sa validation que les minutes sont déduites.
    await this.abonnements.debiter(tx, reservation.id, now);

    const paiement = await tx.paiement.create({
      data: {
        moyen: reservation.minutesAbonnement > 0 ? MoyenPaiement.ABONNEMENT : args.moyen,
        montantCents: reservation.resteAPayerCents,
        reservationId: reservation.id,
        stripePaymentIntentId: args.stripePaymentIntentId,
        valideParAdminId: args.adminId,
      },
    });
    // Rien à facturer si la séance est entièrement couverte (bon cadeau déjà facturé
    // à la vente, ou abonnement déjà facturé à l'activation).
    if (reservation.resteAPayerCents === 0) {
      if (reservation.modePaiement === ModePaiement.EN_LIGNE) {
        await this.outbox.enqueue(tx, 'RESERVATION_CONFIRMEE', reservation.client.email, { reservationId: reservation.id });
      }
      return 'CONFIRMEE';
    }
    const facture = await this.factures.creer(tx, {
      paiementId: paiement.id,
      reservationId: reservation.id,
      libelle: `${reservation.soinNom} - réservation ${reservation.reference}`,
      clientNom: reservation.contactNom,
      clientEmail: reservation.client.email,
      prestationTTCCents: reservation.prixTTCCents,
      deductionBonCents: reservation.montantBonCents,
      montantTTCCents: reservation.resteAPayerCents,
      date: now,
    });

    // Pour un paiement sur place, la confirmation du RDV a déjà été envoyée à la réservation.
    if (reservation.modePaiement === ModePaiement.EN_LIGNE) {
      await this.outbox.enqueue(tx, 'RESERVATION_CONFIRMEE', reservation.client.email, { reservationId: reservation.id });
    }
    await this.outbox.enqueue(tx, 'FACTURE', reservation.client.email, { factureId: facture.id });
    return 'CONFIRMEE';
  }

  /** Paiement d'un bon confirmé : émet le code, fixe l'expiration, facture, emails. Idempotent. */
  async confirmerBonCadeau(tx: Tx, bon: BonCadeau, args: { stripePaymentIntentId: string; now?: Date }): Promise<'CONFIRME' | 'DEJA_PAYE'> {
    if (bon.statut === StatutBonCadeau.PAYE) return 'DEJA_PAYE';
    if (bon.statut !== StatutBonCadeau.EN_ATTENTE) throw new Error(`Bon ${bon.referenceAchat} non confirmable`);
    const now = args.now ?? new Date();

    let code = genererCodeCadeau();
    for (let i = 0; i < 5 && (await tx.bonCadeau.findUnique({ where: { code } })); i++) code = genererCodeCadeau();

    const dateExpiration = DateTime.fromJSDate(now, { zone: this.config.cabinetTimezone })
      .plus({ months: this.config.bonCadeauValiditeMois })
      .endOf('day')
      .toJSDate();

    const maj = await tx.bonCadeau.updateMany({
      where: { id: bon.id, statut: StatutBonCadeau.EN_ATTENTE },
      data: { statut: StatutBonCadeau.PAYE, code, payeLe: now, dateExpiration },
    });
    if (maj.count !== 1) return 'DEJA_PAYE';

    const paiement = await tx.paiement.create({
      data: {
        moyen: MoyenPaiement.CARTE_STRIPE,
        montantCents: bon.montantInitialCents,
        bonCadeauId: bon.id,
        stripePaymentIntentId: args.stripePaymentIntentId,
      },
    });
    const facture = await this.factures.creer(tx, {
      paiementId: paiement.id,
      bonCadeauId: bon.id,
      libelle: `Bon cadeau ${bon.referenceAchat}`,
      clientNom: bon.acheteurNom,
      clientEmail: bon.acheteurEmail,
      prestationTTCCents: bon.montantInitialCents,
      deductionBonCents: 0,
      montantTTCCents: bon.montantInitialCents,
      date: now,
    });

    await this.outbox.enqueue(tx, 'BON_CADEAU_DESTINATAIRE', bon.destinataireEmail, { bonCadeauId: bon.id });
    await this.outbox.enqueue(tx, 'FACTURE', bon.acheteurEmail, { factureId: facture.id });
    return 'CONFIRME';
  }

  /**
   * Annule une réservation et libère immédiatement le créneau (le statut ANNULEE
   * l'exclut du calcul des disponibilités) ainsi que les montants de bons mis de côté.
   * Les minutes d'abonnement sont recréditées. Les montants de bon cadeau déjà
   * DÉBITÉS (réservation payée) ne le sont pas automatiquement : décision commerciale.
   */
  async annulerReservation(tx: Tx, reservation: Reservation & { client: Client }, par: AnnulePar, now = new Date()): Promise<boolean> {
    const maj = await tx.reservation.updateMany({
      where: { id: reservation.id, statut: { not: StatutReservation.ANNULEE } },
      data: { statut: StatutReservation.ANNULEE, annuleLe: now, annulePar: par, expireLe: null },
    });
    if (maj.count !== 1) return false;
    await this.bons.liberer(tx, reservation.id, now);
    await this.abonnements.recrediter(tx, reservation.id, now);
    if (par !== AnnulePar.SYSTEME) {
      await this.outbox.enqueue(tx, 'RESERVATION_ANNULEE', reservation.client.email, { reservationId: reservation.id });
    }
    return true;
  }
}
