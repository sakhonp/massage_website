import { Inject, Injectable, Logger } from '@nestjs/common';
import Stripe from 'stripe';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';

export type TypeAchat = 'reservation' | 'bon_cadeau';

@Injectable()
export class StripeService {
  private readonly logger = new Logger(StripeService.name);
  readonly client: Stripe;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    this.client = new Stripe(config.stripeSecretKey);
  }

  async creerCheckout(args: {
    type: TypeAchat;
    id: string;
    reference: string;
    libelle: string;
    montantCents: number;
    email: string;
    expireLe: Date;
    retourPath: string;
  }): Promise<Stripe.Checkout.Session> {
    const metadata = { type: args.type, id: args.id, reference: args.reference };
    const base = `${this.config.frontendUrl}${args.retourPath}`;
    const sep = base.includes('?') ? '&' : '?';
    return this.client.checkout.sessions.create(
      {
        mode: 'payment',
        line_items: [
          {
            quantity: 1,
            price_data: { currency: 'eur', unit_amount: args.montantCents, product_data: { name: args.libelle } },
          },
        ],
        customer_email: args.email,
        client_reference_id: args.reference,
        metadata,
        payment_intent_data: { metadata },
        expires_at: Math.floor(args.expireLe.getTime() / 1000),
        success_url: `${base}${sep}statut=succes&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${base}${sep}statut=annule&session_id={CHECKOUT_SESSION_ID}`,
      },
      // Une seule session par réservation/bon, même si l'appel est rejoué.
      { idempotencyKey: `checkout-${args.type}-${args.id}` },
    );
  }

  /** Lit l'état d'une session de paiement directement chez Stripe. */
  recupererSession(sessionId: string): Promise<Stripe.Checkout.Session> {
    return this.client.checkout.sessions.retrieve(sessionId);
  }

  /** Vérifie la signature du webhook. Lève une erreur si elle est invalide. */
  construireEvenement(rawBody: Buffer, signature: string): Stripe.Event {
    return this.client.webhooks.constructEvent(rawBody, signature, this.config.stripeWebhookSecret);
  }

  /** Expire une session encore ouverte (best effort, ex. après annulation). */
  async expirerSession(sessionId: string): Promise<void> {
    try {
      const s = await this.client.checkout.sessions.retrieve(sessionId);
      if (s.status === 'open') await this.client.checkout.sessions.expire(sessionId);
    } catch (e) {
      this.logger.warn(`Impossible d'expirer la session ${sessionId} : ${(e as Error).message}`);
    }
  }

  /** Remboursement intégral, idempotent (rejouable sans double remboursement). */
  async rembourser(paymentIntentId: string, motif: string): Promise<void> {
    await this.client.refunds.create(
      { payment_intent: paymentIntentId, metadata: { motif } },
      { idempotencyKey: `refund-${paymentIntentId}` },
    );
  }
}
