import { INestApplication } from '@nestjs/common';
import { PrismaClient, Soin } from '@prisma/client';
import * as argon2 from 'argon2';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { base32Decode, codePourPas, pasCourant } from '../src/auth/totp';
import { creerApp, prochainJour, resetDonnees, reservationBody } from './helpers';

const EMAIL = 'praticienne@example.test';
const MDP = 'un-mot-de-passe-solide';

/** Code TOTP valide pour un secret donné (décalé de `decalage` pas de 30 s). */
const totp = (secret: string, decalage = 0) => codePourPas(base32Decode(secret), pasCourant() + decalage);

describe('Espace praticien : sécurité (2FA obligatoire)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    process.env.ADMIN_2FA_OBLIGATOIRE = 'true';
    process.env.CABINET_EMAIL = 'salon@example.test';
    ({ app, prisma } = await creerApp());
  });
  beforeEach(async () => {
    await resetDonnees(prisma);
    await prisma.admin.create({ data: { email: EMAIL, passwordHash: await argon2.hash(MDP) } });
  });
  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  async function activer2fa(): Promise<{ secret: string; token: string }> {
    const login = await http().post('/api/admin/auth/login').send({ email: EMAIL, password: MDP }).expect(200);
    expect(login.body.etape).toBe('ACTIVATION_2FA');
    const init = await http().post('/api/admin/auth/2fa/initier').send({ jeton: login.body.jeton }).expect(200);
    const fin = await http().post('/api/admin/auth/2fa/activer').send({ jeton: login.body.jeton, code: totp(init.body.secret) }).expect(200);
    return { secret: init.body.secret, token: fin.body.accessToken };
  }

  it('première connexion : activation de la 2FA obligatoire, QR code, secret chiffré en base', async () => {
    const login = await http().post('/api/admin/auth/login').send({ email: EMAIL, password: MDP }).expect(200);
    expect(login.body).toEqual({ etape: 'ACTIVATION_2FA', jeton: expect.any(String) });
    // Le jeton intermédiaire n'ouvre pas l'espace praticien.
    await http().get('/api/admin/moi').set('Authorization', `Bearer ${login.body.jeton}`).expect(401);

    const init = await http().post('/api/admin/auth/2fa/initier').send({ jeton: login.body.jeton }).expect(200);
    expect(init.body.qrCode).toMatch(/^data:image\/png;base64,/);
    expect(init.body.otpauthUrl).toContain('otpauth://totp/');
    await http().post('/api/admin/auth/2fa/activer').send({ jeton: login.body.jeton, code: '000000' }).expect(401);

    const fin = await http().post('/api/admin/auth/2fa/activer').send({ jeton: login.body.jeton, code: totp(init.body.secret) }).expect(200);
    expect(fin.body.etape).toBe('CONNECTE');
    const moi = await http().get('/api/admin/moi').set('Authorization', `Bearer ${fin.body.accessToken}`).expect(200);
    expect(moi.body).toMatchObject({ email: EMAIL, totpActif: true });

    const admin = await prisma.admin.findUniqueOrThrow({ where: { email: EMAIL } });
    expect(admin.totpSecret).not.toContain(init.body.secret);
    expect(await prisma.journalAction.count({ where: { action: 'ACTIVATION_2FA' } })).toBe(1);
  });

  it('connexions suivantes : mot de passe puis code ; un code ne sert qu’une fois', async () => {
    const { secret } = await activer2fa();
    // Le code de l'activation ne peut pas être rejoué ; on prend le pas suivant.
    const login = await http().post('/api/admin/auth/login').send({ email: EMAIL, password: MDP }).expect(200);
    expect(login.body.etape).toBe('CODE_2FA');
    await http().get('/api/admin/moi').set('Authorization', `Bearer ${login.body.jeton}`).expect(401);
    const code = totp(secret, 1);
    const ok = await http().post('/api/admin/auth/2fa').send({ jeton: login.body.jeton, code }).expect(200);
    await http().get('/api/admin/moi').set('Authorization', `Bearer ${ok.body.accessToken}`).expect(200);

    const login2 = await http().post('/api/admin/auth/login').send({ email: EMAIL, password: MDP }).expect(200);
    await http().post('/api/admin/auth/2fa').send({ jeton: login2.body.jeton, code }).expect(401);
  });

  it('verrouillage après 5 échecs, même avec le bon mot de passe ensuite ; email d’alerte', async () => {
    for (let i = 0; i < 5; i++) await http().post('/api/admin/auth/login').send({ email: EMAIL, password: 'mauvais-mot-de-passe' }).expect(401);
    const res = await http().post('/api/admin/auth/login').send({ email: EMAIL, password: MDP }).expect(401);
    expect(res.body.message).toMatch(/Trop de tentatives/);
    const alertes = await prisma.emailOutbox.findMany({ where: { type: 'ALERTE_SECURITE' } });
    expect(alertes.map((a) => a.destinataire).sort()).toEqual([EMAIL, 'salon@example.test'].sort());
    expect(await prisma.connexionAdmin.count({ where: { succes: false, motif: 'MOT_DE_PASSE' } })).toBe(5);
  });

  it('les mauvais codes 2FA comptent aussi dans le verrouillage', async () => {
    await activer2fa();
    const login = await http().post('/api/admin/auth/login').send({ email: EMAIL, password: MDP }).expect(200);
    for (let i = 0; i < 5; i++) await http().post('/api/admin/auth/2fa').send({ jeton: login.body.jeton, code: '123456' }).expect(401);
    expect((await prisma.admin.findUniqueOrThrow({ where: { email: EMAIL } })).verrouilleJusqua!.getTime()).toBeGreaterThan(Date.now());
  });

  it('email inconnu : même réponse qu’un mauvais mot de passe, tentative journalisée', async () => {
    const res = await http().post('/api/admin/auth/login').send({ email: 'inconnu@example.test', password: MDP }).expect(401);
    expect(res.body.message).toBe('Identifiants incorrects');
    expect(await prisma.connexionAdmin.count({ where: { motif: 'COMPTE_INCONNU' } })).toBe(1);
  });

  it('alerte email lors d’une connexion depuis une nouvelle adresse IP', async () => {
    const { secret } = await activer2fa();
    await prisma.connexionAdmin.updateMany({ data: { ip: '203.0.113.5' } }); // connexions précédentes : autre IP
    const login = await http().post('/api/admin/auth/login').send({ email: EMAIL, password: MDP }).expect(200);
    await http().post('/api/admin/auth/2fa').send({ jeton: login.body.jeton, code: totp(secret, 1) }).expect(200);
    expect(await prisma.emailOutbox.count({ where: { type: 'ALERTE_CONNEXION' } })).toBeGreaterThan(0);
  });

  it('« faire confiance à cet appareil » : plus de code pendant 30 jours, mot de passe toujours exigé, révocable', async () => {
    const { secret } = await activer2fa();
    const login = await http().post('/api/admin/auth/login').send({ email: EMAIL, password: MDP }).expect(200);
    const ok = await http().post('/api/admin/auth/2fa').send({ jeton: login.body.jeton, code: totp(secret, 1), memoriser: true }).expect(200);
    const jetonAppareil = ok.body.jetonAppareil as string;
    expect(jetonAppareil).toEqual(expect.any(String));
    // Le jeton d'appareil n'ouvre pas l'espace praticien à lui seul.
    await http().get('/api/admin/moi').set('Authorization', `Bearer ${jetonAppareil}`).expect(401);

    const direct = await http().post('/api/admin/auth/login').send({ email: EMAIL, password: MDP, jetonAppareil }).expect(200);
    expect(direct.body.etape).toBe('CONNECTE');
    await http().get('/api/admin/moi').set('Authorization', `Bearer ${direct.body.accessToken}`).expect(200);
    expect(await prisma.connexionAdmin.count({ where: { motif: 'APPAREIL_DE_CONFIANCE' } })).toBe(1);

    // Mauvais mot de passe : refusé malgré l'appareil de confiance.
    await http().post('/api/admin/auth/login').send({ email: EMAIL, password: 'mauvais-mot-de-passe', jetonAppareil }).expect(401);
    // Jeton falsifié : retour au code 2FA.
    const faux = await http().post('/api/admin/auth/login').send({ email: EMAIL, password: MDP, jetonAppareil: jetonAppareil + 'x' }).expect(200);
    expect(faux.body.etape).toBe('CODE_2FA');
    // Révocation (CLI oublier-appareils / mot-de-passe / reinitialiser-2fa) : retour au code 2FA.
    await prisma.admin.update({ where: { email: EMAIL }, data: { confianceVersion: { increment: 1 } } });
    const revoque = await http().post('/api/admin/auth/login').send({ email: EMAIL, password: MDP, jetonAppareil }).expect(200);
    expect(revoque.body.etape).toBe('CODE_2FA');
  });

  it('sans « faire confiance », aucun jeton d’appareil n’est délivré', async () => {
    const { secret } = await activer2fa();
    const login = await http().post('/api/admin/auth/login').send({ email: EMAIL, password: MDP }).expect(200);
    const ok = await http().post('/api/admin/auth/2fa').send({ jeton: login.body.jeton, code: totp(secret, 1) }).expect(200);
    expect(ok.body.jetonAppareil).toBeUndefined();
  });

  it('agenda : URL secrète .ics avec les rendez-vous, régénérable et désactivable', async () => {
    const { token } = await activer2fa();
    const auth = { Authorization: `Bearer ${token}` };
    expect((await http().get('/api/admin/agenda').set(auth).expect(200)).body).toEqual({ url: null });
    await http().post('/api/admin/agenda').expect(401);

    const soin60 = await prisma.soin.findFirstOrThrow({ where: { slug: 'thai-60' } });
    const body = reservationBody(soin60.id, prochainJour(2), '14:00');
    const res = await http().post('/api/reservations').send(body).expect(201);
    const reference = res.body.reservation.reference as string;

    const { url } = (await http().post('/api/admin/agenda').set(auth).expect(200)).body as { url: string };
    expect(url).toMatch(/\/api\/agenda\/[\w-]{40,}\.ics$/);
    const chemin = new URL(url).pathname;
    const ics = await http().get(chemin).expect(200);
    expect(ics.headers['content-type']).toMatch(/^text\/calendar/);
    expect(ics.text).toContain('BEGIN:VCALENDAR');
    expect(ics.text).toContain(`UID:${reference}@sayfon-thai-massage`);
    expect(ics.text).toContain(body.nom);

    // Une réservation annulée disparaît de l'agenda.
    const acces = await http().post('/api/reservations/acces').send({ reference, email: body.email }).expect(200);
    await http().post('/api/reservations/moi/annuler').set({ Authorization: `Bearer ${acces.body.accessToken}` }).expect(200);
    expect((await http().get(chemin).expect(200)).text).not.toContain(reference);

    // Régénération : l'ancienne URL ne fonctionne plus.
    const nouvelle = (await http().post('/api/admin/agenda').set(auth).expect(200)).body.url as string;
    expect(nouvelle).not.toBe(url);
    await http().get(chemin).expect(404);
    await http().delete('/api/admin/agenda').set(auth).expect(200);
    await http().get(new URL(nouvelle).pathname).expect(404);
    await http().get('/api/agenda/nimporte-quoi.ics').expect(404);
  });

  it('notifie le salon à chaque réservation, déplacement et annulation par le client', async () => {
    const { soin60 } = await resetDonnees(prisma);
    const body = reservationBody(soin60.id, prochainJour(2), '14:00');
    const res = await http().post('/api/reservations').send(body).expect(201);
    const acces = await http().post('/api/reservations/acces').send({ reference: res.body.reservation.reference, email: body.email }).expect(200);
    const auth = { Authorization: `Bearer ${acces.body.accessToken}` };
    await http().post('/api/reservations/moi/deplacer').set(auth).send({ date: prochainJour(3), heure: '15:00' }).expect(200);
    await http().post('/api/reservations/moi/annuler').set(auth).expect(200);
    const notifs = await prisma.emailOutbox.findMany({ where: { type: 'PRATICIEN_RESERVATION' }, orderBy: { createdAt: 'asc' } });
    expect(notifs.map((n) => (n.payload as { evenement: string }).evenement)).toEqual(['NOUVELLE', 'DEPLACEE', 'ANNULEE']);
    expect(notifs.every((n) => n.destinataire === 'salon@example.test')).toBe(true);
  });
});

describe('Espace praticien : planning, clients, ventes, exports', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let soin60: Soin;
  let token: string;
  const http = () => request(app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const mardi = prochainJour(2);

  beforeAll(async () => {
    process.env.ADMIN_2FA_OBLIGATOIRE = 'false';
    ({ app, prisma } = await creerApp());
  });
  beforeEach(async () => {
    ({ soin60 } = await resetDonnees(prisma));
    await prisma.admin.create({ data: { email: EMAIL, passwordHash: await argon2.hash(MDP) } });
    token = (await http().post('/api/admin/auth/login').send({ email: EMAIL, password: MDP }).expect(200)).body.accessToken;
  });
  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  it('toutes les routes de l’espace exigent une connexion', async () => {
    for (const url of ['/api/admin/moi', '/api/admin/tableau-de-bord', '/api/admin/clients', `/api/admin/ventes?du=${mardi}&au=${mardi}`, '/api/admin/journal/connexions']) {
      await http().get(url).expect(401);
    }
  });

  it('badge « client régulier » à partir de 3 séances passées', async () => {
    const body = reservationBody(soin60.id, mardi, '14:00', { email: 'fidele@example.test' });
    await http().post('/api/reservations').send(body).expect(201);
    const client = await prisma.client.findUniqueOrThrow({ where: { email: 'fidele@example.test' } });
    // 3 séances passées (insérées directement : on ne peut pas réserver dans le passé)
    for (let i = 1; i <= 3; i++) {
      const debut = new Date(Date.now() - i * 7 * 24 * 3600_000);
      await prisma.reservation.create({
        data: {
          reference: `RES-90000${i}`, clientId: client.id, soinId: soin60.id, soinNom: 'Thaï 60 min', dureeSoinMinutes: 60, battementMinutes: 15,
          debut, fin: new Date(debut.getTime() + 3600_000), finBlocage: new Date(debut.getTime() + 75 * 60_000),
          contactNom: 'Fidèle', contactTelephone: '0600000000', prixTTCCents: 7500, resteAPayerCents: 7500, modePaiement: 'SUR_PLACE', statut: 'PAYE',
        },
      });
    }
    const planning = await http().get(`/api/admin/planning?du=${mardi}&au=${mardi}`).set(auth()).expect(200);
    expect(planning.body.reservations[0].client).toMatchObject({ seances: 3, regulier: true, telephone: '06 12 34 56 78' });
    const clients = await http().get('/api/admin/clients?q=fidele').set(auth()).expect(200);
    expect(clients.body.items[0]).toMatchObject({ email: 'fidele@example.test', seances: 3, regulier: true });
    const fiche = await http().get(`/api/admin/clients/${client.id}`).set(auth()).expect(200);
    expect(fiche.body.reservations).toHaveLength(4);
  });

  it('encaissement au salon → ligne au livre des recettes, exports Excel et PDF, journal', async () => {
    const r1 = await http().post('/api/reservations').send(reservationBody(soin60.id, mardi, '11:00', { nom: 'Alice A' })).expect(201);
    const r2 = await http().post('/api/reservations').send(reservationBody(soin60.id, mardi, '14:00', { nom: 'Bruno B' })).expect(201);
    for (const r of [r1, r2]) await http().post(`/api/admin/reservations/${r.body.reservation.reference}/valider-paiement`).set(auth()).expect(200);

    const tdb = await http().get('/api/admin/tableau-de-bord').set(auth()).expect(200);
    expect(tdb.body.recettesDuMois).toEqual({ nombre: 2, totalCents: 15000 });

    const annee = new Date().getFullYear();
    const du = `${annee}-01-01`;
    const au = `${annee}-12-31`;
    const v = await http().get(`/api/admin/ventes?du=${du}&au=${au}`).set(auth()).expect(200);
    expect(v.body).toMatchObject({ nombre: 2, totalCents: 15000 });
    expect(v.body.lignes.map((l: { client: string }) => l.client)).toEqual(['Alice A', 'Bruno B']);
    expect(v.body.lignes[0]).toMatchObject({ moyenLibelle: 'Au salon (CB / espèces)', nature: 'Thaï 60 min', reference: expect.stringMatching(/^RES-/) });

    const xlsx = await http().get(`/api/admin/ventes/export.xlsx?du=${du}&au=${au}`).set(auth()).responseType('blob').expect(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsx.body);
    const ws = wb.getWorksheet('Livre des recettes')!;
    expect(ws.getRow(5).getCell(1).value).toBe('Date');
    expect(ws.getRow(6).getCell(3).value).toBe('Alice A');
    expect(ws.getRow(8).getCell(7).result ?? ws.getRow(8).getCell(7).value).toEqual(150);

    const pdf = await http().get(`/api/admin/ventes/export.pdf?du=${du}&au=${au}`).set(auth()).responseType('blob').expect(200);
    expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF');

    const actions = await http().get('/api/admin/journal/actions').set(auth()).expect(200);
    expect(actions.body.items.map((a: { action: string }) => a.action)).toEqual(
      expect.arrayContaining(['ENCAISSEMENT_SEANCE', 'EXPORT_VENTES_EXCEL', 'EXPORT_VENTES_PDF']),
    );
    expect(actions.body.items[0].ip).toBeTruthy();
  });

  it('blocage puis suppression : journalisés, créneaux rendus', async () => {
    const b = await http().post('/api/admin/blocages').set(auth()).send({ dateDebut: mardi, heureDebut: '15:00', dateFin: mardi, heureFin: '18:00', motif: 'Formation' }).expect(201);
    await http().delete(`/api/admin/blocages/${b.body.id}`).set(auth()).expect(200);
    const dispo = await http().get(`/api/disponibilites?date=${mardi}&soinId=${soin60.id}`).expect(200);
    expect(dispo.body.creneaux.map((c: { heure: string }) => c.heure)).toContain('16:00');
    expect(await prisma.journalAction.count({ where: { action: { in: ['BLOCAGE_CREE', 'BLOCAGE_SUPPRIME'] } } })).toBe(2);
  });
});
