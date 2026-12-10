import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { DateTime } from 'luxon';
import Stripe from 'stripe';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { StripeService } from '../src/paiements/stripe.service';
import { configurerApp } from '../src/setup';

export const ZONE = 'Europe/Paris';

/** Faux Stripe : aucune requête réseau, mais vraie vérification de signature. */
export class FakeStripe {
  sessions = new Map<string, { metadata: Record<string, string>; amount: number }>();
  remboursements: string[] = [];
  /** Sessions considérées comme payées chez Stripe (pour tester la synchronisation sans webhook). */
  payees = new Set<string>();
  expirees: string[] = [];
  private n = 0;
  private real = new Stripe('sk_test_fake');

  async creerCheckout(args: { type: string; id: string; reference: string; montantCents: number }): Promise<Stripe.Checkout.Session> {
    const id = `cs_test_${++this.n}_${Date.now()}`;
    this.sessions.set(id, { metadata: { type: args.type, id: args.id, reference: args.reference }, amount: args.montantCents });
    return { id, url: `https://checkout.stripe.test/${id}` } as Stripe.Checkout.Session;
  }
  async recupererSession(id: string): Promise<Stripe.Checkout.Session> {
    const s = this.sessions.get(id);
    if (!s) throw new Error('No such checkout.session');
    const paye = this.payees.has(id);
    return {
      id, object: 'checkout.session', status: paye ? 'complete' : 'open', payment_status: paye ? 'paid' : 'unpaid',
      amount_total: s.amount, currency: 'eur', metadata: s.metadata, payment_intent: `pi_${id}`,
    } as unknown as Stripe.Checkout.Session;
  }
  construireEvenement(raw: Buffer, sig: string): Stripe.Event {
    return this.real.webhooks.constructEvent(raw, sig, process.env.STRIPE_WEBHOOK_SECRET!);
  }
  async expirerSession(id: string) {
    this.expirees.push(id);
  }
  async rembourser(pi: string) {
    this.remboursements.push(pi);
  }
}

export async function creerApp(): Promise<{ app: INestApplication; prisma: PrismaClient; stripe: FakeStripe }> {
  const stripe = new FakeStripe();
  const mod = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(StripeService)
    .useValue(stripe)
    .compile();
  const app = mod.createNestApplication({ rawBody: true });
  configurerApp(app);
  await app.init();
  return { app, prisma: new PrismaClient(), stripe };
}

/** Vide la base et pose un jeu de données connu. */
export async function resetDonnees(prisma: PrismaClient) {
  // Ordre enfants → parents (clés étrangères).
  const tables = [
    'JournalAction', 'ConnexionAdmin',
    'EmailOutbox', 'StripeEvent', 'Facture', 'CompteurFacture', 'Paiement', 'UtilisationBon', 'UtilisationAbonnement',
    'Reservation', 'BonCadeau', 'Abonnement', 'FormuleAbonnement', 'Client', 'CreneauBloque', 'Soin', 'PlageOuverture',
    'BattementJour', 'Admin', 'Cabinet',
  ];
  for (const t of tables) await prisma.$executeRawUnsafe(`DELETE FROM \`${t}\``);

  await prisma.cabinet.create({ data: { id: 1, nom: 'Test', timezone: ZONE } });
  // Ouvert tous les jours 10:00-20:00 ; battement 15 min, sauf mercredi 30 min.
  await prisma.plageOuverture.createMany({ data: [1, 2, 3, 4, 5, 6, 7].map((j) => ({ jourSemaine: j, debutMinutes: 600, finMinutes: 1200 })) });
  await prisma.battementJour.createMany({ data: [1, 2, 3, 4, 5, 6, 7].map((j) => ({ jourSemaine: j, minutes: j === 3 ? 30 : 15 })) });
  const soin60 = await prisma.soin.create({ data: { slug: 'thai-60', categorie: 'Thaï', nom: 'Thaï 60 min', dureeMinutes: 60, prixTTCCents: 7500 } });
  const soin30 = await prisma.soin.create({ data: { slug: 'thai-30', categorie: 'Thaï', nom: 'Thaï 30 min', dureeMinutes: 30, prixTTCCents: 5000 } });
  const soin120 = await prisma.soin.create({ data: { slug: 'thai-120', categorie: 'Thaï', nom: 'Thaï 2 h', dureeMinutes: 120, prixTTCCents: 16000 } });
  const formule5h = await prisma.formuleAbonnement.create({ data: { slug: 'abonnement-5h', nom: '5 heures', minutes: 300, prixTTCCents: 30000 } });
  return { soin60, soin30, soin120, formule5h };
}

/** Prochaine date (AAAA-MM-JJ) tombant le jour ISO donné, au moins `minJours` jours plus tard. */
export function prochainJour(isoWeekday: number, minJours = 7): string {
  let d = DateTime.now().setZone(ZONE).plus({ days: minJours }).startOf('day');
  while (d.weekday !== isoWeekday) d = d.plus({ days: 1 });
  return d.toFormat('yyyy-LL-dd');
}

export function reservationBody(soinId: number, date: string, heure: string, extra: Record<string, unknown> = {}) {
  return {
    soinId,
    date,
    heure,
    nom: 'Jeanne Test',
    email: `client${Math.random().toString(36).slice(2, 8)}@example.test`,
    telephone: '06 12 34 56 78',
    newsletterOptIn: false,
    modePaiement: 'SUR_PLACE',
    acceptCgv: true,
    ...extra,
  };
}

export async function disponibles(app: INestApplication, soinId: number, date: string): Promise<string[]> {
  const res = await request(app.getHttpServer()).get(`/api/disponibilites?date=${date}&soinId=${soinId}`).expect(200);
  return res.body.creneaux.map((c: { heure: string }) => c.heure);
}

/** Envoie un événement Stripe signé au webhook. */
export function envoyerWebhook(app: INestApplication, event: Record<string, unknown>, secret = process.env.STRIPE_WEBHOOK_SECRET!) {
  const payload = JSON.stringify(event);
  const sig = Stripe.webhooks.generateTestHeaderString({ payload, secret });
  return request(app.getHttpServer()).post('/api/stripe/webhook').set('stripe-signature', sig).set('content-type', 'application/json').send(payload);
}

export function evenementSession(type: string, sessionId: string, s: { metadata: Record<string, string>; amount: number }, extra: Record<string, unknown> = {}) {
  return {
    id: `evt_${Math.random().toString(36).slice(2)}`,
    object: 'event',
    type,
    data: {
      object: {
        id: sessionId,
        object: 'checkout.session',
        payment_status: type === 'checkout.session.completed' ? 'paid' : 'unpaid',
        amount_total: s.amount,
        currency: 'eur',
        metadata: s.metadata,
        payment_intent: `pi_${sessionId}`,
        ...extra,
      },
    },
  };
}
