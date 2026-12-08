import { INestApplication } from '@nestjs/common';
import { PrismaClient, Soin } from '@prisma/client';
import request from 'supertest';
import { creerApp, disponibles, FakeStripe, prochainJour, resetDonnees, reservationBody } from './helpers';

describe('Réservations (intégration MySQL)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let stripe: FakeStripe;
  let soin60: Soin;
  let soin30: Soin;
  const mardi = prochainJour(2);
  const mercredi = prochainJour(3);

  beforeAll(async () => {
    ({ app, prisma, stripe } = await creerApp());
  });
  beforeEach(async () => {
    ({ soin60, soin30 } = await resetDonnees(prisma));
  });
  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  describe('chevauchements', () => {
    it('20 clients sur le MÊME créneau au même instant : une seule réservation', async () => {
      const results = await Promise.all(
        Array.from({ length: 20 }, () => http().post('/api/reservations').send(reservationBody(soin60.id, mardi, '14:00'))),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(19);
      expect(await prisma.reservation.count()).toBe(1);
    });

    it('créneaux qui se chevauchent partiellement, en concurrence : un seul gagnant', async () => {
      // 14:00 (60 min + 15) et 14:30 se chevauchent ; 15:15 est bord à bord avec 14:00.
      const heures = ['14:00', '14:30', '14:45', '13:30'];
      const results = await Promise.all(heures.map((h) => http().post('/api/reservations').send(reservationBody(soin60.id, mardi, h))));
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    });

    it('le battement bloque la table après le soin', async () => {
      await http().post('/api/reservations').send(reservationBody(soin60.id, mardi, '14:00')).expect(201);
      const dispo = await disponibles(app, soin30.id, mardi);
      expect(dispo).not.toContain('15:00'); // 14:00-15:00 + 15 min de battement
      expect(dispo).toContain('15:15');
      expect(dispo).not.toContain('13:45'); // 13:45-14:15 + 15 → 14:30, chevauche
      expect(dispo).toContain('13:15'); // 13:15-13:45 + 15 → 14:00, bord à bord
    });

    it('un créneau bloqué par le praticien n’est pas réservable', async () => {
      await prisma.creneauBloque.create({ data: { debut: new Date(`${mardi}T13:00:00Z`), fin: new Date(`${mardi}T14:00:00Z`) } });
      const dispo = await disponibles(app, soin60.id, mardi);
      expect(dispo.length).toBeGreaterThan(0);
      for (const h of ['14:00', '14:30']) expect(dispo).not.toContain(h); // 13:00Z = 14:00 ou 15:00 locale selon la saison
    });

    it('refuse un créneau hors horaires ou hors grille', async () => {
      await http().post('/api/reservations').send(reservationBody(soin60.id, mardi, '19:30')).expect(409); // finirait à 20:30
      await http().post('/api/reservations').send(reservationBody(soin60.id, mardi, '14:07')).expect(409);
    });

    it('valide les entrées et refuse les champs inconnus', async () => {
      await http().post('/api/reservations').send({ ...reservationBody(soin60.id, mardi, '14:00'), email: 'pas-un-email' }).expect(400);
      await http().post('/api/reservations').send({ ...reservationBody(soin60.id, mardi, '14:00'), statut: 'PAYE' }).expect(400);
      await http().post('/api/reservations').send({ ...reservationBody(soin60.id, mardi, '14:00'), acceptCgv: false }).expect(400);
    });
  });

  describe('référence et accès client', () => {
    it('génère une référence RES-xxxxxx et un accès par référence + email', async () => {
      const body = reservationBody(soin60.id, mardi, '10:00');
      const res = await http().post('/api/reservations').send(body).expect(201);
      const ref = res.body.reservation.reference;
      expect(ref).toMatch(/^RES-\d{6}$/);
      expect(res.body.reservation.statut).toBe('EN_ATTENTE');

      await http().post('/api/reservations/acces').send({ reference: ref, email: 'autre@example.test' }).expect(401);
      const acces = await http().post('/api/reservations/acces').send({ reference: ref, email: body.email }).expect(200);
      const moi = await http().get('/api/reservations/moi').set('Authorization', `Bearer ${acces.body.accessToken}`).expect(200);
      expect(moi.body.reference).toBe(ref);
      // Le jeton client n'ouvre pas l'admin.
      await http().get(`/api/admin/reservations/${ref}`).set('Authorization', `Bearer ${acces.body.accessToken}`).expect(401);
    });

    it('les disponibilités publiques ne révèlent rien des autres clients', async () => {
      await http().post('/api/reservations').send(reservationBody(soin60.id, mardi, '10:00')).expect(201);
      const res = await http().get(`/api/disponibilites?date=${mardi}&soinId=${soin60.id}`).expect(200);
      expect(JSON.stringify(res.body)).not.toMatch(/example\.test|Jeanne|RES-/);
    });
  });

  async function reserverEtAcceder(heure: string, date = mardi, soinId = soin60.id) {
    const body = reservationBody(soinId, date, heure);
    const res = await http().post('/api/reservations').send(body).expect(201);
    const acces = await http().post('/api/reservations/acces').send({ reference: res.body.reservation.reference, email: body.email }).expect(200);
    return { ref: res.body.reservation.reference as string, token: acces.body.accessToken as string };
  }

  describe('déplacement', () => {
    it('déplace vers un créneau libre et recalcule le battement du nouveau jour', async () => {
      const { ref, token } = await reserverEtAcceder('14:00');
      await http().post('/api/reservations/moi/deplacer').set('Authorization', `Bearer ${token}`).send({ date: mercredi, heure: '11:00' }).expect(200);
      const r = await prisma.reservation.findUniqueOrThrow({ where: { reference: ref } });
      expect(r.battementMinutes).toBe(30); // mercredi
      expect((r.finBlocage.getTime() - r.debut.getTime()) / 60_000).toBe(90);
      // L'ancien créneau est libéré, le nouveau est pris.
      expect(await disponibles(app, soin60.id, mardi)).toContain('14:00');
      expect(await disponibles(app, soin60.id, mercredi)).not.toContain('11:00');
    });

    it('refuse un déplacement sur un créneau occupé', async () => {
      await reserverEtAcceder('16:00');
      const { token } = await reserverEtAcceder('10:00');
      await http().post('/api/reservations/moi/deplacer').set('Authorization', `Bearer ${token}`).send({ date: mardi, heure: '16:30' }).expect(409);
    });

    it('peut se décaler sur son propre créneau (chevauchement avec soi-même autorisé)', async () => {
      const { token } = await reserverEtAcceder('14:00');
      await http().post('/api/reservations/moi/deplacer').set('Authorization', `Bearer ${token}`).send({ date: mardi, heure: '14:30' }).expect(200);
    });
  });

  describe('annulation', () => {
    it('passe à ANNULEE et libère immédiatement le créneau', async () => {
      const { ref, token } = await reserverEtAcceder('14:00');
      expect(await disponibles(app, soin60.id, mardi)).not.toContain('14:00');
      const res = await http().post('/api/reservations/moi/annuler').set('Authorization', `Bearer ${token}`).expect(200);
      expect(res.body.statut).toBe('ANNULEE');
      expect(await disponibles(app, soin60.id, mardi)).toContain('14:00');
      // Un autre client peut le réserver tout de suite.
      await http().post('/api/reservations').send(reservationBody(soin60.id, mardi, '14:00')).expect(201);
      expect((await prisma.reservation.findUniqueOrThrow({ where: { reference: ref } })).statut).toBe('ANNULEE');
    });
  });

  describe('paiement en ligne non finalisé', () => {
    it('le créneau redevient libre une fois le délai de paiement dépassé', async () => {
      const res = await http().post('/api/reservations').send(reservationBody(soin60.id, mardi, '14:00', { modePaiement: 'EN_LIGNE' })).expect(201);
      expect(res.body.checkoutUrl).toContain('checkout.stripe.test');
      expect(await disponibles(app, soin60.id, mardi)).not.toContain('14:00');
      await prisma.reservation.updateMany({ data: { expireLe: new Date(Date.now() - 1000) } });
      expect(await disponibles(app, soin60.id, mardi)).toContain('14:00');
      expect(stripe.sessions.size).toBe(1);
    });
  });
});
