# Backend – cabinet de massage

API NestJS 12 + Prisma 6 + MySQL 8 : planning, réservations, bons cadeaux, paiements Stripe, factures, emails et administration. Un praticien, une table.

**Configuration actuelle du cabinet** : réservations payées **uniquement sur place** (`RESERVATION_PAIEMENT_EN_LIGNE=false`), ou par bon cadeau, ou décomptées d'un **abonnement annuel** (5 h / 300 €, 10 h / 600 €, payé au salon) ; **bons cadeaux payés en ligne** (Stripe) ; **pas de TVA** (`TVA_MODE=FRANCHISE`, mention art. 293 B sur les factures) ; ouverture **11:00–19:30**. Le paiement en ligne des réservations reste implémenté et testé : il s'active en passant la variable à `true`.

## Prérequis

- **Node.js ≥ 24.9** (NestJS 12 est en ESM ; Jest n'accepte de le charger qu'à partir de Node 24.9 pour les tests. L'application démarre dès Node 22.12.)
- MySQL 8
- Un compte Stripe (mode test) et la [Stripe CLI](https://docs.stripe.com/stripe-cli) pour recevoir les webhooks en local

## Lancement

```bash
cd backend
npm install
cp .env.example .env          # puis remplir les valeurs (voir le fichier)
npx prisma migrate dev        # crée/maj les tables (la base est créée si elle n'existe pas)
npm run db:seed               # cabinet, horaires, battements, catalogue, compte admin
npm run start:dev             # http://localhost:3000/api/health
```

Webhooks Stripe en local (dans un second terminal) :

```bash
stripe login
stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired --forward-to localhost:3000/api/stripe/webhook
# copier le secret whsec_… affiché dans STRIPE_WEBHOOK_SECRET, puis relancer l'API
```

Production : `npm run build && npm run db:deploy && npm run start:prod`. Dans le Dashboard Stripe, créer un endpoint webhook vers `https://VOTRE_API/api/stripe/webhook` avec les événements `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`.

**Les tables se gèrent uniquement via Prisma** (`prisma/schema.prisma` + `npx prisma migrate dev --name description_du_changement`). MySQL Workbench sert à consulter les données, pas à modifier la structure : sinon le schéma et la base divergent.

## Espace praticien

Interface : `/log` (connexion) puis `/espace` sur le site. Utilisable sur téléphone.

- **Mode actuel** : connexion par **mot de passe seul** (`ADMIN_2FA_OBLIGATOIRE=false`, valeur par défaut). Verrouillage après 5 échecs, alertes email et journal restent actifs. Les points ci-dessous sur la 2FA ne s'appliquent que si `ADMIN_2FA_OBLIGATOIRE=true`.
- **Connexion (2FA activée)** : email + mot de passe, puis code à 6 chiffres d'une application d'authentification (Google Authenticator, Microsoft Authenticator…). À la première connexion, la double authentification est **obligatoire** : un QR code s'affiche à scanner.
- **Confort** : un code reste accepté environ 1 min 30 après sa disparition de l'écran. Case « Faire confiance à cet appareil » : le code n'est plus demandé sur cet appareil pendant 30 jours (le mot de passe, toujours). Changer le mot de passe, réinitialiser la 2FA ou `oublier-appareils` révoque tous les appareils de confiance.
- **Agenda** : onglet Agenda → adresse secrète `.ics` à laquelle s'abonnent Google Agenda, Calendrier iPhone ou Outlook (lecture seule, rendez-vous + périodes bloquées, réservations annulées retirées). Régénérer l'adresse coupe l'ancienne.
- **Protections** : verrouillage 15 min après 5 échecs (mot de passe ou code) avec email d'alerte ; email d'alerte à chaque connexion depuis une nouvelle adresse IP ; un code ne peut servir qu'une fois ; secrets 2FA chiffrés en base (AES-256-GCM) ; journal de toutes les tentatives et des actions sensibles (encaissements, annulations, blocages, activations, exports).
- **Écrans** : Aujourd'hui · Planning (jour/semaine, encaisser, annuler, bloquer une période) · Clients (historique, badge « régulier » à partir de 3 séances) · Abonnements (activer à l'encaissement, soldes) · Ventes (livre des recettes, export Excel et PDF, factures) · Bons cadeaux · Sécurité (journaux).

### Outil de secours (sur le serveur)

```bash
npm run admin -- liste
npm run admin -- creer <email>              # nouveau compte (demande le mot de passe)
npm run admin -- mot-de-passe <email>
npm run admin -- reinitialiser-2fa <email>  # téléphone perdu : nouveau QR code à la prochaine connexion
npm run admin -- debloquer <email>
npm run admin -- oublier-appareils <email>  # appareil volé : le code 2FA sera redemandé partout
```

Ces opérations sont volontairement impossibles depuis le site : si la 2FA pouvait être désactivée en ligne, elle ne protégerait plus rien.

## Tests

```bash
npm test                      # unitaires (calcul des créneaux, TVA, codes) – sans base
npm run test:e2e -- --runInBand   # intégration contre MySQL (DATABASE_URL_TEST, base dédiée, vidée)
```

Couverture : chevauchements en concurrence réelle (20 requêtes simultanées), battement, blocages, déplacement (battement recalculé), annulation (créneau libéré immédiatement), expiration du paiement en ligne, webhooks (signature, rejeu, doublons, montant incohérent, paiement tardif → remboursement), bons cadeaux (émission, vérification, débit après paiement, double dépense simultanée, libération), numérotation des factures sous concurrence, routes admin.

## Architecture

```
src/
  config/        variables d'environnement validées au démarrage
  prisma/        client, transactions READ COMMITTED, verrous (planning, bon cadeau)
  common/        dates (fuseau du cabinet), montants (centimes, TVA), codes aléatoires
  planning/      calcul pur des créneaux + vérification sous verrou
  reservations/  création, accès client, déplacement, annulation, expiration
  bons-cadeaux/  achat, vérification, mise de côté / débit / libération du solde
  abonnements/   souscription, activation au salon, décompte et recrédit des minutes
  paiements/     Stripe Checkout, webhooks idempotents, transitions de paiement
  factures/      numérotation continue, PDF
  emails/        outbox transactionnelle + envoi SMTP avec retries
  admin/         login JWT, planning, paiements sur place, blocages, historiques
  auth/          guards JWT admin / client (secrets et audiences distincts)
```

### Garanties clés

| Problème | Solution |
|---|---|
| Deux clients réservent le même créneau au même instant | Toute écriture sur le planning commence par `SELECT … FOR UPDATE` sur la ligne `Cabinet` : les réservations sont sérialisées, puis le chevauchement est vérifié sous ce verrou (READ COMMITTED). Simple et sûr pour une seule table. |
| Période bloquée | `[debut, finBlocage)` = soin + battement du jour. Le soin doit finir avant la fermeture ; le battement peut déborder. |
| Créneau bloqué par un paiement en ligne abandonné | `expireLe` = expiration de la session Stripe (30 min) + 15 min. Passé ce délai le créneau est libre ; un job et le webhook `checkout.session.expired` passent la réservation en ANNULEE. |
| Paiement déclaré réussi par le navigateur | Seul le webhook signé (ou un admin, pour le paiement sur place) passe en PAYE. `success_url` n'affiche qu'un statut. |
| Webhook reçu plusieurs fois | L'id d'événement est inséré dans `StripeEvent` dans la même transaction que son traitement (clé primaire). Transitions `updateMany WHERE statut = EN_ATTENTE`. |
| Paiement reçu après expiration, créneau repris | Réservation annulée, remboursement Stripe automatique (clé d'idempotence). |
| Double utilisation des heures d'un abonnement | Ligne de l'abonnement verrouillée (`FOR UPDATE`) dans la transaction de réservation ; décrément conditionnel `minutesRestantes >= durée`. |
| Double dépense d'un bon | Montant « mis de côté » (`UtilisationBon RESERVEE`) sous verrou du bon ; solde disponible = solde − mises de côté. Débit réel au paiement confirmé. |
| Numéros de facture | Compteur par année verrouillé et incrémenté dans la transaction de confirmation : ni trou ni doublon (contrairement à `AUTO_INCREMENT`). |
| Email perdu / envoyé pour une transaction annulée | Outbox écrite dans la transaction métier, envoyée par un job toutes les 30 s, 8 tentatives avec délai croissant. |
| Montants | Centimes entiers partout ; HT = arrondi(TTC / (1 + taux)), TVA = TTC − HT. |
| Fuseau horaire | Stockage UTC, calculs dans `CABINET_TIMEZONE` à partir de l'heure murale (changements d'heure gérés). |

### Statuts

- Réservation : `EN_ATTENTE` → `PAYE` | `ANNULEE`. Paiement sur place : reste `EN_ATTENTE` (RDV confirmé) jusqu'à validation par l'admin.
- Bon cadeau : `EN_ATTENTE` (aucun code) → `PAYE` (code émis) | `ANNULE`.
- Utilisation de bon : `RESERVEE` → `DEBITEE` | `LIBEREE`.
- Abonnement : `EN_ATTENTE` (demandé, inutilisable) → `ACTIF` (réglé au salon, 12 mois) | `ANNULE`. Utilisation : `DEBITEE` → `RECREDITEE` si la séance est annulée.

### Abonnements

Demande en ligne (`POST /abonnements`) → email avec la référence `ABO-XXXXXX` → règlement au salon → l'admin valide (`POST /admin/abonnements/:reference/valider-paiement`) : activation pour 12 mois, facture, email. Pour réserver, le client fournit `referenceAbonnement` + l'email du titulaire : la durée du soin est décomptée immédiatement et la séance est PAYE (aucune facture de séance : l'abonnement a été facturé à l'activation). Non cumulable avec un bon cadeau sur la même séance. Le RDV doit avoir lieu avant l'expiration.

## API

Préfixe : `/api`. Corps et réponses en JSON. Montants en **centimes**, dates `AAAA-MM-JJ`, heures `HH:MM` (heure locale du cabinet). Les champs non documentés sont refusés (400).

### Public

| Méthode | Route | Description |
|---|---|---|
| GET | `/health` | État de l'API et de la base |
| GET | `/soins` | Catalogue actif |
| GET | `/disponibilites?date=&soinId=` | Créneaux libres `{ creneaux: [{ heure, debut }] }` |
| POST | `/reservations` | Créer une réservation (10/min/IP) |
| GET | `/reservations/statut-paiement?session_id=` | Statut après retour Stripe |
| POST | `/reservations/acces` | `{ reference, email }` → `{ accessToken, reservation }` (5/min/IP) |
| GET | `/reservations/moi` | 🔑 client – détail |
| GET | `/reservations/moi/disponibilites?date=` | 🔑 client – créneaux pour un déplacement |
| POST | `/reservations/moi/deplacer` | 🔑 client – `{ date, heure }` |
| POST | `/reservations/moi/annuler` | 🔑 client |
| GET | `/abonnements/formules` | Formules d'abonnement |
| POST | `/abonnements` | Demande d'abonnement `{ formuleId, nom, email, telephone, acceptCgv }` (5/min/IP) |
| POST | `/abonnements/verifier` | `{ reference, email, soinId? }` → solde, validité, utilisable pour ce soin (10/min/IP) |
| POST | `/bons-cadeaux` | Acheter un bon → `{ referenceAchat, checkoutUrl }` (5/min/IP) |
| POST | `/bons-cadeaux/verifier` | `{ code, soinId }` → montant utilisable (10/min/IP) |
| GET | `/bons-cadeaux/statut-paiement?session_id=` | Statut après retour Stripe |
| POST | `/stripe/webhook` | Webhooks Stripe (signature obligatoire) |

`POST /reservations` :

```json
{
  "soinId": 3, "date": "2027-01-12", "heure": "14:00",
  "nom": "Jeanne Martin", "email": "jeanne@exemple.fr", "telephone": "06 12 34 56 78",
  "newsletterOptIn": true, "codeCadeau": "ABCD-EFGH-JKMN", "referenceAbonnement": null,
  "acceptCgv": true
}
```

`modePaiement` est optionnel (`SUR_PLACE` par défaut) ; `EN_LIGNE` est refusé (400) tant que `RESERVATION_PAIEMENT_EN_LIGNE=false`.

Réponse `201` : `{ reservation: {...}, checkoutUrl }`. `checkoutUrl` vaut `null` pour un paiement sur place ou une réservation entièrement couverte par un bon. Sinon, rediriger le navigateur vers cette URL. `409` : créneau indisponible. `400` + `raison` (`INVALIDE`, `EXPIRE`, `SOLDE_EPUISE`) : bon non utilisable.

🔑 client : en-tête `Authorization: Bearer <accessToken>` obtenu via `/reservations/acces` (valable 30 min). Modification ou annulation impossible moins de `DELAI_MODIFICATION_HEURES` avant le RDV.

### Administration (🔐 `Authorization: Bearer <token admin>`)

| Méthode | Route | Description |
|---|---|---|
| POST | `/admin/auth/login` | `{ email, password, jetonAppareil? }` → `CONNECTE` / `CODE_2FA` / `ACTIVATION_2FA` (5/min/IP) |
| POST | `/admin/auth/2fa` | `{ jeton, code, memoriser? }` → `{ accessToken, jetonAppareil? }` |
| GET / POST / DELETE | `/admin/agenda` | Lire / (re)générer / désactiver l'URL secrète de l'agenda |
| GET | `/agenda/:jeton.ics` | Flux iCalendar (public, protégé par le secret de l'URL) |
| GET | `/admin/planning?du=&au=&inclureAnnulees=` | RDV (avec coordonnées client) + blocages, 3 mois max |
| GET | `/admin/reservations/:reference` | Détail complet (bons, paiements, factures) |
| POST | `/admin/reservations/:reference/valider-paiement` | Encaissement sur place → PAYE + facture |
| POST | `/admin/reservations/:reference/annuler` | Annulation |
| GET | `/admin/blocages?du=&au=` | Périodes bloquées |
| POST | `/admin/blocages` | `{ dateDebut, heureDebut, dateFin, heureFin, motif? }` (409 si des RDV existent) |
| DELETE | `/admin/blocages/:id` | Supprimer un blocage |
| GET | `/admin/factures?annee=&page=` | Historique des factures (50/page) |
| GET | `/admin/factures/:id/pdf` | PDF de la facture |
| GET | `/admin/bons-cadeaux?statut=&page=` | Bons et soldes |
| GET | `/admin/bons-cadeaux/:id` | Bon + historique des utilisations |
| GET | `/admin/abonnements?statut=&page=` | Abonnements et soldes |
| GET | `/admin/abonnements/:reference` | Abonnement + séances décomptées, paiements, factures |
| POST | `/admin/abonnements/:reference/valider-paiement` | Règlement au salon → ACTIF 12 mois + facture |
| POST | `/admin/abonnements/:reference/annuler` | Annuler une demande non réglée |

## Mise en production

Le `Dockerfile` de ce dossier produit l'image de production (Railway, Render, Fly.io, VPS) : `npm ci`, `prisma generate`, build, puis au démarrage `prisma migrate deploy` et `node dist/main.js`. Une seule instance (tâches planifiées). Health check : `GET /api/health`. Après le premier déploiement, dans le shell de l'hébergeur : `npm run db:seed` puis `npm run admin -- creer <email>`.

## Variables d'environnement

Toutes sont décrites dans [`.env.example`](.env.example). L'API refuse de démarrer si une variable obligatoire manque : `DATABASE_URL`, `FRONTEND_URL`, `JWT_ADMIN_SECRET`, `JWT_CLIENT_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `MAIL_FROM`.

## Points à valider côté métier

- **TVA** : franchise (`TVA_MODE=FRANCHISE`). En cas de dépassement des seuils de la franchise, passer à `ASSUJETTI` : le bon cadeau est alors traité comme un bon à usage unique (TVA collectée à la vente), à faire valider par l'expert-comptable.
- **Annulation d'une réservation déjà payée** : statut ANNULEE et créneau libéré, mais **ni remboursement Stripe ni recrédit du bon automatiques** (politique commerciale à définir).
- **Horaires et battements** : 11:00–19:30 du mardi au samedi dans le seed, battement 15 min (20 le samedi). Modifiables dans les tables `PlageOuverture` et `BattementJour`. Le seed ne recrée pas les horaires s'il en existe déjà.
- **Catalogue** : la carte du salon est dans `prisma/seed.ts` (`CATALOGUE`, `FORMULES_ABONNEMENT`). Modifier un prix = modifier ce fichier puis `npm run db:seed` (met à jour les prix, retire les soins absents). Le front lit la carte depuis l'API : aucun prix n'est écrit dans le front.
- **Remboursement d'un abonnement réglé** : non automatisé, à définir (article 8 des CGV, à compléter).
