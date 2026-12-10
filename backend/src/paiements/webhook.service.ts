import { Injectable, Logger } from '@nestjs/common';
import { AnnulePar, MoyenPaiement, StatutBonCadeau, StatutReservation } from '@prisma/client';
import Stripe from 'stripe';
import { overlaps } from '../common/time';
import { PlanningService } from '../planning/planning.service';
import { isUniqueViolation, lockPlanning, PrismaService, Tx } from '../prisma/prisma.service';
import { ConfirmationService } from './confirmation.service';
import { StripeService } from './stripe.service';

/**
 * Traitement des webhooks Stripe.
 *
 * - Seuls les événements à la signature valide arrivent ici (vérifiée au contrôleur).
 * - Idempotence : l'id de l'événement est inséré dans StripeEvent DANS la même
 *   transaction que son traitement. Un événement rejoué tombe sur la clé
 *   primaire et est ignoré ; un traitement qui échoue annule aussi l'insertion,
 *   et Stripe renverra l'événement.
 * - Le statut PAYE n'est posé qu'ici (ou par un admin pour le paiement sur place) :
 *   la redirection navigateur vers success_url ne prouve rien.
 */
@Injectable()
export class WebhookService {
  private readonly logger = new Logger(WebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly confirmation: ConfirmationService,
    private readonly planning: PlanningService,
  ) {}

  async traiter(event: Stripe.Event): Promise<'TRAITE' | 'DEJA_TRAITE' | 'IGNORE'> {
    const gere = [
      'checkout.session.completed',
      'checkout.session.async_payment_succeeded',
      'checkout.session.async_payment_failed',
      'checkout.session.expired',
    ];
    if (!gere.includes(event.type)) return 'IGNORE';

    try {
      return await this.prisma.transaction(async (tx) => {
        await tx.stripeEvent.create({ data: { id: event.id, type: event.type } });
        const session = event.data.object as Stripe.Checkout.Session;
        switch (event.type) {
          case 'checkout.session.completed':
          case 'checkout.session.async_payment_succeeded':
            if (session.payment_status === 'paid') await this.paiementReussi(tx, session);
            break;
          case 'checkout.session.async_payment_failed':
          case 'checkout.session.expired':
            await this.paiementAbandonne(tx, session);
            break;
        }
        return 'TRAITE' as const;
      });
    } catch (e) {
      if (isUniqueViolation(e)) return 'DEJA_TRAITE';
      throw e;
    }
  }

  /**
   * Filet de sécurité si le webhook tarde ou s'est perdu : interroge Stripe
   * directement (source de vérité, pas le navigateur) et applique le même
   * traitement que le webhook. Sans risque de doublon : les transitions ne
   * passent qu'une fois de EN_ATTENTE à PAYE, et le webhook arrivé ensuite
   * trouve le paiement déjà enregistré.
   */
  async synchroniserSession(sessionId: string): Promise<void> {
    try {
      const session = await this.stripe.recupererSession(sessionId);
      if (session.status !== 'complete' || session.payment_status !== 'paid') return;
      await this.prisma.transaction((tx) => this.paiementReussi(tx, session));
      this.logger.log(`Session ${sessionId} confirmée par interrogation directe de Stripe`);
    } catch (e) {
      this.logger.warn(`Synchronisation de la session ${sessionId} impossible : ${(e as Error).message}`);
    }
  }

  private paymentIntentId(session: Stripe.Checkout.Session): string {
    const pi = session.payment_intent;
    if (!pi) throw new Error(`Session ${session.id} payée sans payment_intent`);
    return typeof pi === 'string' ? pi : pi.id;
  }

  private async paiementReussi(tx: Tx, session: Stripe.Checkout.Session) {
    const type = session.metadata?.type;
    const pi = this.paymentIntentId(session);

    if (type === 'reservation') {
      // Verrou planning d'abord (même ordre que les réservations : pas d'interblocage).
      await lockPlanning(tx);
      const r = await tx.reservation.findUnique({ where: { stripeSessionId: session.id }, include: { client: true } });
      if (!r) throw new Error(`Réservation introuvable pour la session ${session.id}`);
      if (r.statut === StatutReservation.PAYE) return;
      this.verifierMontant(session, r.resteAPayerCents);

      // Cas limite : le webhook arrive après l'expiration du délai de paiement
      // et le créneau a été repris, ou la réservation a déjà été annulée.
      const now = new Date();
      let creneauPerdu = r.statut === StatutReservation.ANNULEE;
      if (!creneauPerdu) {
        const occupees = await this.planning.periodesOccupees(tx, r.debut, r.finBlocage, now, r.id);
        creneauPerdu = occupees.some((o) => overlaps(r.debut, r.finBlocage, o.debut, o.fin));
      }
      if (creneauPerdu) {
        this.logger.warn(`Paiement reçu pour ${r.reference} mais créneau indisponible : remboursement`);
        await this.confirmation.annulerReservation(tx, r, AnnulePar.SYSTEME, now);
        await this.stripe.rembourser(pi, `creneau_indisponible_${r.reference}`);
        return;
      }
      await this.confirmation.confirmerReservation(tx, r, { moyen: MoyenPaiement.CARTE_STRIPE, stripePaymentIntentId: pi, now });
      return;
    }

    if (type === 'bon_cadeau') {
      const bon = await tx.bonCadeau.findUnique({ where: { stripeSessionId: session.id } });
      if (!bon) throw new Error(`Bon cadeau introuvable pour la session ${session.id}`);
      if (bon.statut === StatutBonCadeau.PAYE) return;
      this.verifierMontant(session, bon.montantInitialCents);
      await this.confirmation.confirmerBonCadeau(tx, bon, { stripePaymentIntentId: pi });
      return;
    }

    this.logger.warn(`Session ${session.id} sans metadata.type reconnu : ignorée`);
  }

  private async paiementAbandonne(tx: Tx, session: Stripe.Checkout.Session) {
    const type = session.metadata?.type;
    if (type === 'reservation') {
      const r = await tx.reservation.findUnique({ where: { stripeSessionId: session.id }, include: { client: true } });
      if (r && r.statut === StatutReservation.EN_ATTENTE) {
        await this.confirmation.annulerReservation(tx, r, AnnulePar.SYSTEME);
      }
    } else if (type === 'bon_cadeau') {
      await tx.bonCadeau.updateMany({
        where: { stripeSessionId: session.id, statut: StatutBonCadeau.EN_ATTENTE },
        data: { statut: StatutBonCadeau.ANNULE },
      });
    }
  }

  private verifierMontant(session: Stripe.Checkout.Session, attenduCents: number) {
    if (session.amount_total !== attenduCents || session.currency !== 'eur') {
      // Ne doit jamais arriver (montant fixé côté serveur) : on refuse de valider.
      throw new Error(`Montant inattendu pour la session ${session.id} : ${session.amount_total} ${session.currency}, attendu ${attenduCents} eur`);
    }
  }
}
