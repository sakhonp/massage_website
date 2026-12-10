/**
 * Outil de secours pour les comptes de l'espace praticien, à lancer sur le
 * serveur (ou en local) par la personne qui gère le site :
 *
 *   npm run admin -- liste
 *   npm run admin -- creer <email>              (demande le mot de passe)
 *   npm run admin -- mot-de-passe <email>       (demande le nouveau mot de passe)
 *   npm run admin -- reinitialiser-2fa <email>  (téléphone perdu : la 2FA sera à réactiver)
 *   npm run admin -- debloquer <email>          (après trop de tentatives échouées)
 *   npm run admin -- oublier-appareils <email>  (appareil volé : le code 2FA sera redemandé partout)
 *
 * Changer le mot de passe ou réinitialiser la 2FA révoque aussi tous les
 * « appareils de confiance ».
 *
 * Volontairement absent de l'API : si la 2FA pouvait être désactivée depuis le
 * site, elle ne protégerait plus rien.
 */
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { createInterface } from 'node:readline/promises';

const prisma = new PrismaClient();

async function demanderMotDePasse(): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const mdp = await rl.question('Mot de passe (12 caractères minimum) : ');
  const confirmation = await rl.question('Confirmez le mot de passe : ');
  rl.close();
  if (mdp !== confirmation) throw new Error('Les deux mots de passe sont différents');
  if (mdp.length < 12) throw new Error('Mot de passe trop court (12 caractères minimum)');
  return mdp;
}

async function trouver(email?: string) {
  if (!email) throw new Error('Indiquez l’email du compte');
  const admin = await prisma.admin.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!admin) throw new Error(`Aucun compte praticien pour ${email}`);
  return admin;
}

async function main() {
  const [commande, email] = process.argv.slice(2);
  switch (commande) {
    case 'liste': {
      const admins = await prisma.admin.findMany({ orderBy: { createdAt: 'asc' } });
      for (const a of admins) {
        const verrou = a.verrouilleJusqua && a.verrouilleJusqua > new Date() ? ` • VERROUILLÉ jusqu'à ${a.verrouilleJusqua.toLocaleTimeString('fr-FR')}` : '';
        console.log(`${a.email} • 2FA ${a.totpActif ? 'active' : 'NON activée'}${verrou}`);
      }
      if (admins.length === 0) console.log('Aucun compte.');
      break;
    }
    case 'creer': {
      if (!email) throw new Error('Indiquez l’email du compte');
      const e = email.trim().toLowerCase();
      if (await prisma.admin.findUnique({ where: { email: e } })) throw new Error('Ce compte existe déjà');
      const passwordHash = await argon2.hash(await demanderMotDePasse(), { type: argon2.argon2id });
      await prisma.admin.create({ data: { email: e, passwordHash } });
      console.log(`Compte créé : ${e}. La double authentification sera demandée à la première connexion.`);
      break;
    }
    case 'mot-de-passe': {
      const a = await trouver(email);
      const passwordHash = await argon2.hash(await demanderMotDePasse(), { type: argon2.argon2id });
      await prisma.admin.update({ where: { id: a.id }, data: { passwordHash, echecsConnexion: 0, verrouilleJusqua: null, confianceVersion: { increment: 1 } } });
      await prisma.journalAction.create({ data: { adminId: a.id, action: 'MOT_DE_PASSE_CHANGE_CLI' } });
      console.log('Mot de passe modifié.');
      break;
    }
    case 'reinitialiser-2fa': {
      const a = await trouver(email);
      await prisma.admin.update({ where: { id: a.id }, data: { totpActif: false, totpSecret: null, totpSecretEnAttente: null, totpDernierPas: null, confianceVersion: { increment: 1 } } });
      await prisma.journalAction.create({ data: { adminId: a.id, action: 'REINITIALISATION_2FA_CLI' } });
      console.log('Double authentification réinitialisée : elle sera à réactiver (nouveau QR code) à la prochaine connexion.');
      break;
    }
    case 'debloquer': {
      const a = await trouver(email);
      await prisma.admin.update({ where: { id: a.id }, data: { echecsConnexion: 0, verrouilleJusqua: null } });
      console.log('Compte débloqué.');
      break;
    }
    case 'oublier-appareils': {
      const a = await trouver(email);
      await prisma.admin.update({ where: { id: a.id }, data: { confianceVersion: { increment: 1 } } });
      await prisma.journalAction.create({ data: { adminId: a.id, action: 'APPAREILS_OUBLIES_CLI' } });
      console.log('Appareils de confiance révoqués : le code 2FA sera demandé à la prochaine connexion sur chaque appareil.');
      break;
    }
    default:
      console.log('Commandes : liste | creer <email> | mot-de-passe <email> | reinitialiser-2fa <email> | debloquer <email> | oublier-appareils <email>');
  }
}

main()
  .catch((e) => {
    console.error(`Erreur : ${(e as Error).message}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
