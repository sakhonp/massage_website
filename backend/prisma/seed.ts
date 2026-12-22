/**
 * Données initiales : cabinet, horaires, battements, catalogue, compte admin.
 * Idempotent : peut être relancé sans créer de doublons.
 *
 *   npx prisma db seed
 *
 * Le compte admin n'est créé que si ADMIN_EMAIL et ADMIN_PASSWORD sont définis.
 */
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

// Valeurs par défaut, à ajuster ensuite depuis la base (ou ici avant le 1er seed).
// jourSemaine : 1 = lundi … 7 = dimanche.
const PLAGES: Array<[jour: number, debut: string, fin: string]> = [
  [2, '11:00', '19:30'],
  [3, '11:00', '19:30'],
  [4, '11:00', '19:30'],
  [5, '11:00', '19:30'],
  [6, '11:00', '19:30'],
];

// Pause après chaque massage (minutes). Ce fichier fait foi : relancer le seed met à jour les pauses.
// Les réservations déjà prises gardent la pause calculée à leur création.
const BATTEMENTS: Record<number, number> = {
  1: 30, 2: 30, 3: 30, 4: 30, 5: 30, 6: 30, 7: 30,
};

// Carte du salon (prix TTC en euros). Ce fichier fait foi : relancer le seed
// met à jour prix et durées, et désactive les soins qui n'y figurent plus.
// Les réservations passées gardent leur prix d'origine (copie à la réservation).
const CATALOGUE: Array<{ categorie: string; slugBase: string; formules: Array<[minutes: number, prixEuros: number]> }> = [
  { categorie: 'Massage découverte', slugBase: 'decouverte', formules: [[30, 50]] },
  { categorie: 'Thaï traditionnel', slugBase: 'thai-traditionnel', formules: [[30, 50], [60, 80], [90, 110], [120, 150]] },
  { categorie: 'Massage visage au Gua Sha', slugBase: 'visage-gua-sha', formules: [[30, 50], [60, 80], [90, 110]] },
  { categorie: 'Tête, bras, épaules & mains', slugBase: 'tete-bras-epaules-mains', formules: [[30, 50], [60, 80], [90, 110]] },
  { categorie: 'Réflexologie plantaire', slugBase: 'reflexologie-plantaire', formules: [[30, 50], [60, 80], [90, 110]] },
  // Passage de 15 min pour acheter un bon cadeau (gratuit à la réservation, se place dans les pauses).
  // Réservable uniquement depuis la page Bon cadeau. Doit correspondre à CATEGORIE_PASSAGE (src/planning/passage.ts).
  { categorie: 'Achat bon cadeau', slugBase: 'achat-bon-cadeau', formules: [[15, 0]] },
  { categorie: 'Thaï aux huiles & pierres chaudes', slugBase: 'thai-huiles-pierres-chaudes', formules: [[30, 60], [60, 90], [90, 120], [120, 160]] },
  { categorie: 'Thaï aux huiles chaudes', slugBase: 'thai-huiles-chaudes', formules: [[30, 50], [60, 80], [90, 110], [120, 150]] },
];

// Abonnements annuels, payés au salon, valables sur tous les massages.
const FORMULES_ABONNEMENT: Array<{ slug: string; nom: string; heures: number; prixEuros: number }> = [
  { slug: 'abonnement-5h', nom: '5 heures', heures: 5, prixEuros: 300 },
  { slug: 'abonnement-10h', nom: '10 heures', heures: 10, prixEuros: 600 },
];

const libelleDuree = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60}` : ''}`);

const hhmm = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
};

async function main() {
  await prisma.cabinet.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1, nom: process.env.CABINET_NOM ?? 'Cabinet de massage', timezone: process.env.CABINET_TIMEZONE ?? 'Europe/Paris' },
  });

  if ((await prisma.plageOuverture.count()) === 0) {
    await prisma.plageOuverture.createMany({
      data: PLAGES.map(([jourSemaine, d, f]) => ({ jourSemaine, debutMinutes: hhmm(d), finMinutes: hhmm(f) })),
    });
  }

  for (const [jour, minutes] of Object.entries(BATTEMENTS)) {
    await prisma.battementJour.upsert({
      where: { jourSemaine: Number(jour) },
      update: { minutes },
      create: { jourSemaine: Number(jour), minutes },
    });
  }

  let ordre = 0;
  const slugs: string[] = [];
  for (const c of CATALOGUE) {
    for (const [minutes, prix] of c.formules) {
      const slug = `${c.slugBase}-${minutes}`;
      slugs.push(slug);
      const data = { categorie: c.categorie, nom: `${c.categorie} - ${libelleDuree(minutes)}`, dureeMinutes: minutes, prixTTCCents: prix * 100, ordre: ordre++, actif: true };
      await prisma.soin.upsert({ where: { slug }, update: data, create: { slug, ...data } });
    }
  }
  const desactives = await prisma.soin.updateMany({ where: { slug: { notIn: slugs }, actif: true }, data: { actif: false } });
  if (desactives.count) console.log(`${desactives.count} soin(s) retiré(s) de la carte`);

  let ordreFormule = 0;
  for (const f of FORMULES_ABONNEMENT) {
    const data = { nom: f.nom, minutes: f.heures * 60, prixTTCCents: f.prixEuros * 100, validiteMois: 12, actif: true, ordre: ordreFormule++ };
    await prisma.formuleAbonnement.upsert({ where: { slug: f.slug }, update: data, create: { slug: f.slug, ...data } });
  }

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    if (password.length < 12) throw new Error('ADMIN_PASSWORD doit faire au moins 12 caractères');
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    await prisma.admin.upsert({ where: { email }, update: { passwordHash }, create: { email, passwordHash } });
    console.log(`Admin prêt : ${email}`);
  } else {
    console.log('ADMIN_EMAIL / ADMIN_PASSWORD absents : aucun compte admin créé.');
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
