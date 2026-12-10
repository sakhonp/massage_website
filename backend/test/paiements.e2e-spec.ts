import { INestApplication } from '@nestjs/common';
import { PrismaClient, Soin } from '@prisma/client';
import * as argon2 from 'argon2';
import request from 'supertest';
import { creerApp, envoyerWebhook, evenementSession, FakeStripe, prochainJour, resetDonnees, reservationBody } from './helpers';

describe('Paiements, bons cadeaux, factures, admin (intégration MySQL)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let stripe: FakeStripe;
  let soin60: Soin;
  let soin30: Soin;
  const mardi = prochainJour(2);

  beforeAll(async () => {
    ({ app, prisma, stripe } = await creerApp());
  });
  beforeEach(async () => {
    ({ soin60, soin30 } = await resetDonnees(prisma));
    stripe.sessions.clear();
    stripe.payees.clear();
    stripe.remboursements = [];
  });
  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  async function reservationEnLigne(heure = '14:00', extra: Record<string, unknown> = {}) {
    const res = await http().post('/api/reservations').send(reservationBody(soin60.id, mardi, heure, { modePaiement: 'EN_LIGNE', ...extra })).expect(201);
    const sessionId = [...stripe.sessions.keys()].pop()!;
    return { ref: res.body.reservation.reference as string, sessionId, session: stripe.sessions.get(sessionId)! };
  }

  /** Achète un bon et confirme son paiement par webhook ; renvoie le code émis. */
  async function bonPaye(montantCents: number): Promise<string> {
    await http()
      .post('/api/bons-cadeaux')
      .send({ montantCents, acheteurNom: 'Paul', acheteurEmail: 'paul@example.test', destinataireNom: 'Léa', destinataireEmail: 'lea@example.test', message: 'Joyeux anniversaire', acceptCgv: true })
      .expect(201);
    const sessionId = [...stripe.sessions.keys()].pop()!;
    await envoyerWebhook(app, evenementSession('checkout.session.completed', sessionId, stripe.sessions.get(sessionId)!)).expect(200);
    const bon = await prisma.bonCadeau.findUniqueOrThrow({ where: { stripeSessionId: sessionId } });
    return bon.code!;
  }

  describe('webhooks Stripe', () => {
    it('refuse une signature invalide', async () => {
      const { sessionId, session } = await reservationEnLigne();
      await envoyerWebhook(app, evenementSession('checkout.session.completed', sessionId, session), 'whsec_mauvais').expect(400);
      await http().post('/api/stripe/webhook').send({}).expect(400);
    });

    it('ne passe PAYE qu’à réception du webhook, et le rejeu ne crée aucun doublon', async () => {
      const { ref, sessionId, session } = await reservationEnLigne();
      expect((await http().get(`/api/reservations/statut-paiement?session_id=${sessionId}`).expect(200)).body.statut).toBe('EN_ATTENTE');

      const event = evenementSession('checkout.session.completed', sessionId, session);
      await envoyerWebhook(app, event).expect(200);
      await Promise.all([envoyerWebhook(app, event), envoyerWebhook(app, event), envoyerWebhook(app, event)]);

      const r = await prisma.reservation.findUniqueOrThrow({ where: { reference: ref }, include: { paiements: true, factures: true } });
      expect(r.statut).toBe('PAYE');
      expect(r.expireLe).toBeNull();
      expect(r.paiements).toHaveLength(1);
      expect(r.factures).toHaveLength(1);
      expect(await prisma.stripeEvent.count()).toBe(1);
      const emails = await prisma.emailOutbox.findMany({ where: { payload: { path: '$.reservationId', equals: r.id } } });
      expect(emails.map((e) => e.type)).toEqual(['RESERVATION_CONFIRMEE']);
    });

    it('deux événements différents pour la même session ne paient qu’une fois', async () => {
      const { ref, sessionId, session } = await reservationEnLigne();
      await Promise.all([
        envoyerWebhook(app, evenementSession('checkout.session.completed', sessionId, session)),
        envoyerWebhook(app, evenementSession('checkout.session.async_payment_succeeded', sessionId, session, { payment_status: 'paid' })),
      ]);
      const r = await prisma.reservation.findUniqueOrThrow({ where: { reference: ref }, include: { factures: true } });
      expect(r.factures).toHaveLength(1);
    });

    it('session expirée : réservation annulée par le système', async () => {
      const { ref, sessionId, session } = await reservationEnLigne();
      await envoyerWebhook(app, evenementSession('checkout.session.expired', sessionId, session)).expect(200);
      const r = await prisma.reservation.findUniqueOrThrow({ where: { reference: ref } });
      expect(r.statut).toBe('ANNULEE');
      expect(r.annulePar).toBe('SYSTEME');
    });

    it('paiement reçu après expiration alors que le créneau a été repris : remboursement automatique', async () => {
      const { ref, sessionId, session } = await reservationEnLigne('14:00');
      await prisma.reservation.update({ where: { reference: ref }, data: { expireLe: new Date(Date.now() - 1000) } });
      await http().post('/api/reservations').send(reservationBody(soin60.id, mardi, '14:00')).expect(201);
      await envoyerWebhook(app, evenementSession('checkout.session.completed', sessionId, session)).expect(200);
      expect((await prisma.reservation.findUniqueOrThrow({ where: { reference: ref } })).statut).toBe('ANNULEE');
      expect(stripe.remboursements).toEqual([`pi_${sessionId}`]);
      expect(await prisma.facture.count()).toBe(0);
    });

    it('webhook perdu : la page de retour confirme quand même en interrogeant Stripe, sans doublon ensuite', async () => {
      await http()
        .post('/api/bons-cadeaux')
        .send({ montantCents: 9000, acheteurNom: 'Paul', acheteurEmail: 'paul@example.test', destinataireNom: 'Léa', destinataireEmail: 'lea@example.test', acceptCgv: true })
        .expect(201);
      const sessionId = [...stripe.sessions.keys()].pop()!;

      // Pas encore payé chez Stripe : reste en attente.
      expect((await http().get(`/api/bons-cadeaux/statut-paiement?session_id=${sessionId}`).expect(200)).body.statut).toBe('EN_ATTENTE');

      // Payé chez Stripe, mais aucun webhook reçu (terminal « stripe listen » fermé, panne…).
      stripe.payees.add(sessionId);
      expect((await http().get(`/api/bons-cadeaux/statut-paiement?session_id=${sessionId}`).expect(200)).body.statut).toBe('PAYE');
      const bon = await prisma.bonCadeau.findUniqueOrThrow({ where: { stripeSessionId: sessionId } });
      expect(bon.code).toMatch(/^[A-Z2-9]{4}-/);
      expect(await prisma.emailOutbox.count({ where: { type: 'BON_CADEAU_DESTINATAIRE' } })).toBe(1);

      // Le webhook finit par arriver : aucun second paiement, aucune seconde facture.
      await envoyerWebhook(app, evenementSession('checkout.session.completed', sessionId, stripe.sessions.get(sessionId)!)).expect(200);
      expect(await prisma.paiement.count({ where: { bonCadeauId: bon.id } })).toBe(1);
      expect(await prisma.facture.count({ where: { bonCadeauId: bon.id } })).toBe(1);
    });

    it('montant incohérent : refusé (500, Stripe retentera) et rien n’est validé', async () => {
      const { ref, sessionId, session } = await reservationEnLigne();
      await envoyerWebhook(app, evenementSession('checkout.session.completed', sessionId, { ...session, amount: 1 })).expect(500);
      expect((await prisma.reservation.findUniqueOrThrow({ where: { reference: ref } })).statut).toBe('EN_ATTENTE');
      expect(await prisma.stripeEvent.count()).toBe(0);
    });
  });

  describe('bons cadeaux', () => {
    it('pas de code avant paiement ; code, expiration et emails après', async () => {
      await http()
        .post('/api/bons-cadeaux')
        .send({ montantCents: 9000, acheteurNom: 'Paul', acheteurEmail: 'paul@example.test', destinataireNom: 'Léa', destinataireEmail: 'lea@example.test', acceptCgv: true })
        .expect(201);
      const enAttente = await prisma.bonCadeau.findFirstOrThrow();
      expect(enAttente.code).toBeNull();

      const code = await bonPaye(5000);
      expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      const bon = await prisma.bonCadeau.findUniqueOrThrow({ where: { code } });
      expect(bon.dateExpiration!.getTime()).toBeGreaterThan(Date.now() + 360 * 24 * 3600_000);
      const types = (await prisma.emailOutbox.findMany({ orderBy: { createdAt: 'asc' } })).map((e) => `${e.type}:${e.destinataire}`);
      expect(types).toEqual(expect.arrayContaining(['BON_CADEAU_DESTINATAIRE:lea@example.test', 'FACTURE:paul@example.test']));
    });

    it('vérification en temps réel : montant utilisable, expiré, épuisé, inconnu', async () => {
      const code = await bonPaye(5000);
      const ok = await http().post('/api/bons-cadeaux/verifier').send({ code: code.toLowerCase().replace(/-/g, ''), soinId: soin60.id }).expect(200);
      expect(ok.body).toMatchObject({ valide: true, soldeDisponibleCents: 5000, montantUtilisableCents: 5000, resteAPayerCents: 2500 });

      const inconnu = await http().post('/api/bons-cadeaux/verifier').send({ code: 'AAAA-BBBB-CCCC', soinId: soin60.id }).expect(200);
      expect(inconnu.body).toEqual({ valide: false, raison: 'INVALIDE' });

      await prisma.bonCadeau.update({ where: { code }, data: { dateExpiration: new Date(Date.now() - 1000) } });
      const expire = await http().post('/api/bons-cadeaux/verifier').send({ code, soinId: soin60.id }).expect(200);
      expect(expire.body.raison).toBe('EXPIRE');
    });

    it('le solde n’est débité qu’après paiement, puis l’historique est conservé', async () => {
      const code = await bonPaye(5000);
      const { ref, sessionId, session } = await reservationEnLigne('14:00', { codeCadeau: code });
      expect(session.amount).toBe(2500); // 75 € - 50 €

      const bon = await prisma.bonCadeau.findUniqueOrThrow({ where: { code } });
      expect(bon.soldeCents).toBe(5000); // pas encore débité

      await envoyerWebhook(app, evenementSession('checkout.session.completed', sessionId, session)).expect(200);
      const apres = await prisma.bonCadeau.findUniqueOrThrow({ where: { code }, include: { utilisations: true } });
      expect(apres.soldeCents).toBe(0);
      expect(apres.utilisations).toMatchObject([{ montantCents: 5000, statut: 'DEBITEE' }]);
      const f = await prisma.facture.findFirstOrThrow({ where: { reservation: { reference: ref } } });
      expect(f).toMatchObject({ prestationTTCCents: 7500, deductionBonCents: 5000, montantTTCCents: 2500 });
    });

    it('le même solde ne peut pas être dépensé dans deux réservations simultanées', async () => {
      const code = await bonPaye(5000);
      const results = await Promise.all(
        ['10:00', '12:00', '14:00', '16:00'].map((h) => http().post('/api/reservations').send(reservationBody(soin30.id, mardi, h, { codeCadeau: code }))),
      );
      // Soin à 50 € : le bon couvre UNE réservation entière ; les autres sont refusées.
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.filter((r) => r.status === 400).every((r) => r.body.raison === 'SOLDE_EPUISE')).toBe(true);
      const bon = await prisma.bonCadeau.findUniqueOrThrow({ where: { code } });
      expect(bon.soldeCents).toBe(0); // 100 % bon : payé et débité immédiatement
    });

    it('annulation avant paiement : le montant mis de côté redevient disponible', async () => {
      const code = await bonPaye(5000);
      const { sessionId, session } = await reservationEnLigne('14:00', { codeCadeau: code });
      const pendant = await http().post('/api/bons-cadeaux/verifier').send({ code, soinId: soin60.id });
      expect(pendant.body.raison).toBe('SOLDE_EPUISE');
      await envoyerWebhook(app, evenementSession('checkout.session.expired', sessionId, session)).expect(200);
      const apres = await http().post('/api/bons-cadeaux/verifier').send({ code, soinId: soin60.id });
      expect(apres.body.soldeDisponibleCents).toBe(5000);
    });
  });

  describe('factures', () => {
    it('numérotation continue et unique sous confirmations simultanées', async () => {
      const sessions: Array<[string, { metadata: Record<string, string>; amount: number }]> = [];
      for (const h of ['10:00', '11:30', '13:00', '14:30', '16:00', '17:30']) {
        const { sessionId, session } = await reservationEnLigne(h);
        sessions.push([sessionId, session]);
      }
      await Promise.all(sessions.map(([id, s]) => envoyerWebhook(app, evenementSession('checkout.session.completed', id, s)).expect(200)));
      const factures = await prisma.facture.findMany({ orderBy: { sequence: 'asc' } });
      const annee = factures[0].annee;
      expect(factures.map((f) => f.numero)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `FAC-${annee}-000${n}`));
      for (const f of factures) {
        expect(f).toMatchObject({ tauxTvaBps: 2000, montantHTCents: 6250, montantTVACents: 1250, montantTTCCents: 7500 });
      }
    });
  });

  describe('administration', () => {
    async function tokenAdmin() {
      await prisma.admin.create({ data: { email: 'admin@example.test', passwordHash: await argon2.hash('un-mot-de-passe-solide') } });
      const res = await http().post('/api/admin/auth/login').send({ email: 'admin@example.test', password: 'un-mot-de-passe-solide' }).expect(200);
      return res.body.accessToken as string;
    }

    it('les routes admin exigent un jeton valide', async () => {
      await http().get(`/api/admin/planning?du=${mardi}&au=${mardi}`).expect(401);
      await http().get(`/api/admin/planning?du=${mardi}&au=${mardi}`).set('Authorization', 'Bearer faux').expect(401);
      await prisma.admin.create({ data: { email: 'x@example.test', passwordHash: await argon2.hash('un-mot-de-passe-solide') } });
      await http().post('/api/admin/auth/login').send({ email: 'x@example.test', password: 'mauvais' }).expect(401);
      await http().post('/api/admin/auth/login').send({ email: 'inconnu@example.test', password: 'mauvais' }).expect(401);
    });

    it('valide un paiement sur place : PAYE + facture ; refusé pour un paiement en ligne', async () => {
      const token = await tokenAdmin();
      const res = await http().post('/api/reservations').send(reservationBody(soin60.id, mardi, '10:00')).expect(201);
      const ref = res.body.reservation.reference;
      const v = await http().post(`/api/admin/reservations/${ref}/valider-paiement`).set('Authorization', `Bearer ${token}`).expect(200);
      expect(v.body.statut).toBe('PAYE');
      expect(v.body.factures).toHaveLength(1);
      await http().post(`/api/admin/reservations/${ref}/valider-paiement`).set('Authorization', `Bearer ${token}`).expect(409);

      const { ref: refLigne } = await reservationEnLigne('15:00');
      await http().post(`/api/admin/reservations/${refLigne}/valider-paiement`).set('Authorization', `Bearer ${token}`).expect(400);
    });

    it('planning, blocage manuel, annulation, factures PDF, bons', async () => {
      const token = await tokenAdmin();
      const auth = { Authorization: `Bearer ${token}` };
      const res = await http().post('/api/reservations').send(reservationBody(soin60.id, mardi, '10:00')).expect(201);
      const ref = res.body.reservation.reference;

      const planning = await http().get(`/api/admin/planning?du=${mardi}&au=${mardi}`).set(auth).expect(200);
      expect(planning.body.reservations).toHaveLength(1);
      expect(planning.body.reservations[0].client.telephone).toBeDefined();

      // Blocage sur un RDV existant : refusé ; ailleurs : accepté et appliqué au calendrier public.
      await http().post('/api/admin/blocages').set(auth).send({ dateDebut: mardi, heureDebut: '10:30', dateFin: mardi, heureFin: '11:00' }).expect(409);
      await http().post('/api/admin/blocages').set(auth).send({ dateDebut: mardi, heureDebut: '15:00', dateFin: mardi, heureFin: '18:00', motif: 'Formation' }).expect(201);
      const dispo = await http().get(`/api/disponibilites?date=${mardi}&soinId=${soin60.id}`);
      expect(dispo.body.creneaux.map((c: { heure: string }) => c.heure)).not.toContain('16:00');

      await http().post(`/api/admin/reservations/${ref}/annuler`).set(auth).expect(200);
      expect((await prisma.reservation.findUniqueOrThrow({ where: { reference: ref } })).statut).toBe('ANNULEE');

      const code = await bonPaye(5000);
      const factures = await http().get('/api/admin/factures').set(auth).expect(200);
      expect(factures.body.total).toBe(1);
      const pdf = await http().get(`/api/admin/factures/${factures.body.items[0].id}/pdf`).set(auth).responseType('blob').expect(200);
      expect(pdf.headers['content-type']).toBe('application/pdf');
      expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF');

      const bons = await http().get('/api/admin/bons-cadeaux').set(auth).expect(200);
      expect(bons.body.items[0].code).toBe(code);
      await http().get(`/api/admin/bons-cadeaux/${bons.body.items[0].id}`).set(auth).expect(200);
    });
  });
});
