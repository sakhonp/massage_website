import { INestApplication } from '@nestjs/common';
import { PrismaClient, Soin } from '@prisma/client';
import * as argon2 from 'argon2';
import request from 'supertest';
import { creerApp, prochainJour, resetDonnees, reservationBody } from './helpers';

/** Configuration réelle du cabinet : paiement uniquement sur place, pas de TVA. */
describe('Configuration du cabinet (sur place uniquement, franchise de TVA)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let soin60: Soin;
  const mardi = prochainJour(2);

  beforeAll(async () => {
    process.env.RESERVATION_PAIEMENT_EN_LIGNE = 'false';
    process.env.TVA_MODE = 'FRANCHISE';
    ({ app, prisma } = await creerApp());
  });
  beforeEach(async () => {
    ({ soin60 } = await resetDonnees(prisma));
  });
  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('refuse le paiement en ligne d’une réservation', async () => {
    const res = await http().post('/api/reservations').send(reservationBody(soin60.id, mardi, '14:00', { modePaiement: 'EN_LIGNE' })).expect(400);
    expect(res.body.message).toMatch(/au cabinet/);
    expect(await prisma.reservation.count()).toBe(0);
  });

  it('sans mode précisé : paiement sur place, RDV confirmé, en attente d’encaissement', async () => {
    const { modePaiement: _, ...body } = reservationBody(soin60.id, mardi, '14:00');
    const res = await http().post('/api/reservations').send(body).expect(201);
    expect(res.body).toMatchObject({ checkoutUrl: null, reservation: { modePaiement: 'SUR_PLACE', statut: 'EN_ATTENTE' } });
    expect(await prisma.emailOutbox.count({ where: { type: 'RESERVATION_CONFIRMEE' } })).toBe(1);
  });

  it('facture sans TVA, avec la mention art. 293 B, après validation de l’encaissement', async () => {
    await prisma.admin.create({ data: { email: 'admin@example.test', passwordHash: await argon2.hash('un-mot-de-passe-solide') } });
    const login = await http().post('/api/admin/auth/login').send({ email: 'admin@example.test', password: 'un-mot-de-passe-solide' }).expect(200);
    const res = await http().post('/api/reservations').send(reservationBody(soin60.id, mardi, '14:00')).expect(201);
    await http()
      .post(`/api/admin/reservations/${res.body.reservation.reference}/valider-paiement`)
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    const f = await prisma.facture.findFirstOrThrow();
    expect(f).toMatchObject({ tauxTvaBps: 0, montantHTCents: 7500, montantTVACents: 0, montantTTCCents: 7500, mentionTva: 'TVA non applicable, art. 293 B du CGI' });
  });
});
