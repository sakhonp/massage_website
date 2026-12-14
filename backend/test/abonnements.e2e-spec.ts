import { INestApplication } from '@nestjs/common';
import { FormuleAbonnement, PrismaClient, Soin } from '@prisma/client';
import * as argon2 from 'argon2';
import request from 'supertest';
import { creerApp, prochainJour, resetDonnees, reservationBody } from './helpers';

describe('Abonnements (intégration MySQL)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let soin60: Soin;
  let soin120: Soin;
  let formule5h: FormuleAbonnement;
  let token: string;
  const mardi = prochainJour(2);
  const EMAIL = 'abonne@example.test';

  beforeAll(async () => {
    ({ app, prisma } = await creerApp());
  });
  beforeEach(async () => {
    ({ soin60, soin120, formule5h } = await resetDonnees(prisma));
    await prisma.admin.create({ data: { email: 'admin@example.test', passwordHash: await argon2.hash('un-mot-de-passe-solide') } });
    token = (await http().post('/api/admin/auth/login').send({ email: 'admin@example.test', password: 'un-mot-de-passe-solide' })).body.accessToken;
  });
  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });

  async function souscrire(): Promise<string> {
    const res = await http()
      .post('/api/abonnements')
      .send({ formuleId: formule5h.id, nom: 'Abonné Test', email: EMAIL, telephone: '06 11 22 33 44', acceptCgv: true })
      .expect(201);
    return res.body.reference;
  }
  async function abonnementActif(): Promise<string> {
    const ref = await souscrire();
    await http().post(`/api/admin/abonnements/${ref}/valider-paiement`).set(auth()).expect(200);
    return ref;
  }
  const reserverAvec = (ref: string, soinId: number, heure: string, extra: Record<string, unknown> = {}) =>
    http().post('/api/reservations').send(reservationBody(soinId, mardi, heure, { email: EMAIL, referenceAbonnement: ref, ...extra }));

  it('liste les formules actives', async () => {
    const res = await http().get('/api/abonnements/formules').expect(200);
    expect(res.body).toEqual([expect.objectContaining({ nom: '5 heures', minutes: 300, prixTTCCents: 30000 })]);
  });

  it('souscription : EN_ATTENTE, email de demande, inutilisable avant paiement au salon', async () => {
    const ref = await souscrire();
    expect(ref).toMatch(/^ABO-[A-Z0-9]{6}$/);
    expect(await prisma.emailOutbox.count({ where: { type: 'ABONNEMENT_DEMANDE' } })).toBe(1);
    const res = await reserverAvec(ref, soin60.id, '14:00').expect(400);
    expect(res.body.raison).toBe('NON_ACTIF');
  });

  it("validation de l'encaissement : ACTIF pour 1 an, facture, emails ; pas deux fois", async () => {
    const ref = await abonnementActif();
    const a = await prisma.abonnement.findUniqueOrThrow({ where: { reference: ref }, include: { factures: true } });
    expect(a.statut).toBe('ACTIF');
    expect(a.dateExpiration!.getTime()).toBeGreaterThan(Date.now() + 364 * 24 * 3600_000);
    expect(a.factures).toHaveLength(1);
    expect(a.factures[0].montantTTCCents).toBe(30000);
    const types = (await prisma.emailOutbox.findMany()).map((e) => e.type);
    expect(types).toEqual(expect.arrayContaining(['ABONNEMENT_ACTIVE', 'FACTURE']));
    await http().post(`/api/admin/abonnements/${ref}/valider-paiement`).set(auth()).expect(409);
  });

  it('réservation avec abonnement : minutes mises de côté, déduites seulement à la validation de la séance', async () => {
    const ref = await abonnementActif();
    const res = await reserverAvec(ref, soin60.id, '14:00').expect(201);
    const reference = res.body.reservation.reference as string;
    expect(res.body.reservation).toMatchObject({ statut: 'EN_ATTENTE', resteAPayerCents: 0, minutesAbonnement: 60 });
    // Pas encore déduit, mais plus réservable.
    expect((await prisma.abonnement.findUniqueOrThrow({ where: { reference: ref } })).minutesRestantes).toBe(300);
    let v = await http().post('/api/abonnements/verifier').send({ reference: ref, email: EMAIL }).expect(200);
    expect(v.body).toMatchObject({ valide: true, minutesRestantes: 300, minutesReservees: 60, minutesDisponibles: 240, minutesTotal: 300 });

    // La praticienne valide la séance : les minutes sont déduites, sans facture (abonnement déjà facturé).
    const val = await http().post(`/api/admin/reservations/${reference}/valider-paiement`).set(auth()).expect(200);
    expect(val.body.statut).toBe('PAYE');
    const a = await prisma.abonnement.findUniqueOrThrow({ where: { reference: ref }, include: { utilisations: true } });
    expect(a.minutesRestantes).toBe(240);
    expect(a.utilisations).toMatchObject([{ minutes: 60, statut: 'DEBITEE' }]);
    expect(await prisma.paiement.findFirst({ where: { reservation: { reference } } })).toMatchObject({ moyen: 'ABONNEMENT', montantCents: 0 });
    expect(await prisma.facture.count({ where: { reservationId: { not: null } } })).toBe(0);
    v = await http().post('/api/abonnements/verifier').send({ reference: ref, email: EMAIL }).expect(200);
    expect(v.body).toMatchObject({ minutesRestantes: 240, minutesReservees: 0, minutesDisponibles: 240 });
    // Une seconde validation est refusée (pas de double déduction).
    await http().post(`/api/admin/reservations/${reference}/valider-paiement`).set(auth()).expect(409);
    expect((await prisma.abonnement.findUniqueOrThrow({ where: { reference: ref } })).minutesRestantes).toBe(240);
  });

  it("refuse un autre email que celui du titulaire (même réponse qu'une référence inconnue)", async () => {
    const ref = await abonnementActif();
    const res = await reserverAvec(ref, soin60.id, '14:00', { email: 'autre@example.test' }).expect(400);
    expect(res.body.raison).toBe('INVALIDE');
    const v = await http().post('/api/abonnements/verifier').send({ reference: ref, email: 'autre@example.test' }).expect(200);
    expect(v.body).toEqual({ valide: false, raison: 'INVALIDE' });
  });

  it('solde insuffisant : refusé avec le nombre de minutes restantes', async () => {
    const ref = await abonnementActif();
    await reserverAvec(ref, soin120.id, '11:00').expect(201);
    await reserverAvec(ref, soin120.id, '14:00').expect(201);
    const res = await reserverAvec(ref, soin120.id, '17:00').expect(400);
    expect(res.body).toMatchObject({ raison: 'SOLDE_INSUFFISANT', minutesRestantes: 60 });
    await reserverAvec(ref, soin60.id, '17:30').expect(201); // les 60 dernières minutes passent
  });

  it('réservations simultanées : le solde ne peut pas être dépassé', async () => {
    const ref = await abonnementActif();
    const results = await Promise.all(['10:00', '12:30', '15:00', '17:30'].map((h) => reserverAvec(ref, soin120.id, h)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(2); // 300 min / 120
    const v = await http().post('/api/abonnements/verifier').send({ reference: ref, email: EMAIL }).expect(200);
    expect(v.body).toMatchObject({ minutesReservees: 240, minutesDisponibles: 60 });
  });

  it("annulation avant la séance : les minutes mises de côté redeviennent disponibles", async () => {
    const ref = await abonnementActif();
    const res = await reserverAvec(ref, soin60.id, '14:00').expect(201);
    const acces = await http().post('/api/reservations/acces').send({ reference: res.body.reservation.reference, email: EMAIL }).expect(200);
    await http().post('/api/reservations/moi/annuler').set('Authorization', `Bearer ${acces.body.accessToken}`).expect(200);
    const a = await prisma.abonnement.findUniqueOrThrow({ where: { reference: ref }, include: { utilisations: true } });
    expect(a.minutesRestantes).toBe(300);
    expect(a.utilisations).toMatchObject([{ minutes: 60, statut: 'LIBEREE' }]);
    const v = await http().post('/api/abonnements/verifier').send({ reference: ref, email: EMAIL }).expect(200);
    expect(v.body).toMatchObject({ minutesReservees: 0, minutesDisponibles: 300 });
  });

  it('séance validée puis annulée par la praticienne : les minutes déduites sont rendues', async () => {
    const ref = await abonnementActif();
    const reference = (await reserverAvec(ref, soin60.id, '14:00').expect(201)).body.reservation.reference as string;
    await http().post(`/api/admin/reservations/${reference}/valider-paiement`).set(auth()).expect(200);
    await http().post(`/api/admin/reservations/${reference}/annuler`).set(auth()).expect(200);
    const a = await prisma.abonnement.findUniqueOrThrow({ where: { reference: ref }, include: { utilisations: true } });
    expect(a.minutesRestantes).toBe(300);
    expect(a.utilisations).toMatchObject([{ minutes: 60, statut: 'RECREDITEE' }]);
  });

  it('abonnement expiré : refusé', async () => {
    const ref = await abonnementActif();
    await prisma.abonnement.update({ where: { reference: ref }, data: { dateExpiration: new Date(Date.now() - 1000) } });
    expect((await reserverAvec(ref, soin60.id, '14:00').expect(400)).body.raison).toBe('EXPIRE');
  });

  it('abonnement et bon cadeau ne se cumulent pas', async () => {
    const ref = await abonnementActif();
    await reserverAvec(ref, soin60.id, '14:00', { codeCadeau: 'AAAA-BBBB-CCCC' }).expect(400);
  });

  it('admin : liste, détail, annulation d’une demande non payée uniquement', async () => {
    const actif = await abonnementActif();
    const attente = await souscrire();
    const liste = await http().get('/api/admin/abonnements').set(auth()).expect(200);
    expect(liste.body.total).toBe(2);
    await http().get(`/api/admin/abonnements/${actif}`).set(auth()).expect(200);
    await http().post(`/api/admin/abonnements/${actif}/annuler`).set(auth()).expect(400);
    await http().post(`/api/admin/abonnements/${attente}/annuler`).set(auth()).expect(200);
    await http().get('/api/admin/abonnements').expect(401);
  });
});
