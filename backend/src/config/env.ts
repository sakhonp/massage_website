/**
 * Lecture et validation des variables d'environnement au démarrage.
 * L'application refuse de démarrer si une variable obligatoire manque :
 * mieux vaut planter au boot qu'en plein paiement.
 */

export type TvaMode = 'FRANCHISE' | 'ASSUJETTI';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  databaseUrl: string;
  frontendUrl: string;
  /** Adresse publique de l'API (ex. https://api.domaine.fr). Sinon déduite de la requête. */
  apiPublicUrl?: string;
  corsOrigins: string[];
  trustProxy: boolean;

  jwtAdminSecret: string;
  jwtAdminExpiresIn: string;
  jwtClientSecret: string;
  /** Double authentification (application + code) pour l'espace praticien (défaut : non, mot de passe seul). */
  admin2faObligatoire: boolean;
  /** Clé de chiffrement des secrets 2FA en base (dérivée de JWT_ADMIN_SECRET si absente). */
  totpEncryptionKey: string;
  jwtClientExpiresIn: string;

  stripeSecretKey: string;
  stripeWebhookSecret: string;

  /** Clé API Brevo : si présente, les emails partent par l'API HTTPS de Brevo (pas de SMTP). */
  brevoApiKey?: string;

  smtp: {
    host?: string;
    port: number;
    secure: boolean;
    user?: string;
    pass?: string;
    from: string;
  };

  cabinetNom: string;
  cabinetAdresse: string;
  cabinetSiret: string;
  /** N° de TVA intracommunautaire (obligatoire sur les factures si TVA_MODE=ASSUJETTI). */
  cabinetTvaIntra: string;
  /** Email de contact du salon (factures, emails) et de notification du praticien. */
  cabinetEmail: string;
  cabinetTelephone: string;
  cabinetTimezone: string;

  tvaMode: TvaMode;
  tvaTauxBps: number;

  /** false = réservations payables uniquement sur place (le bon cadeau reste utilisable). */
  reservationPaiementEnLigne: boolean;
  /** false (défaut) = achat de bons cadeaux en ligne suspendu (vente au salon uniquement). */
  bonsCadeauxEnLigne: boolean;
  slotStepMinutes: number;
  delaiMinReservationMinutes: number;
  horizonReservationJours: number;
  delaiModificationHeures: number;
  paiementEnLigneTimeoutMinutes: number;
  bonCadeauValiditeMois: number;
  bonCadeauMinCents: number;
  bonCadeauMaxCents: number;
}

function req(env: NodeJS.ProcessEnv, key: string): string {
  const v = env[key];
  if (v === undefined || v.trim() === '') {
    throw new Error(`Variable d'environnement manquante : ${key}`);
  }
  return v.trim();
}

function int(env: NodeJS.ProcessEnv, key: string, def: number, min = 0): number {
  const raw = env[key];
  if (raw === undefined || raw === '') return def;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min) {
    throw new Error(`Variable ${key} invalide : entier >= ${min} attendu`);
  }
  return n;
}

function secret(env: NodeJS.ProcessEnv, key: string): string {
  const v = req(env, key);
  if (v.length < 32) throw new Error(`${key} doit faire au moins 32 caractères`);
  return v;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const tvaMode = (env.TVA_MODE ?? 'FRANCHISE').toUpperCase();
  if (tvaMode !== 'FRANCHISE' && tvaMode !== 'ASSUJETTI') {
    throw new Error('TVA_MODE doit valoir FRANCHISE ou ASSUJETTI');
  }
  const frontendUrl = req(env, 'FRONTEND_URL').replace(/\/+$/, '');
  const jwtAdminSecret = secret(env, 'JWT_ADMIN_SECRET');
  const jwtClientSecret = secret(env, 'JWT_CLIENT_SECRET');
  if (jwtAdminSecret === jwtClientSecret) {
    throw new Error('JWT_ADMIN_SECRET et JWT_CLIENT_SECRET doivent être différents');
  }

  return {
    nodeEnv: env.NODE_ENV ?? 'development',
    port: int(env, 'PORT', 3000, 1),
    databaseUrl: req(env, 'DATABASE_URL'),
    frontendUrl,
    apiPublicUrl: env.API_PUBLIC_URL?.trim().replace(/\/+$/, '') || undefined,
    corsOrigins: (env.CORS_ORIGINS ?? frontendUrl)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    trustProxy: env.TRUST_PROXY === 'true',

    jwtAdminSecret,
    jwtAdminExpiresIn: env.JWT_ADMIN_EXPIRES_IN ?? '8h',
    jwtClientSecret,
    admin2faObligatoire: env.ADMIN_2FA_OBLIGATOIRE === 'true',
    totpEncryptionKey: env.TOTP_ENCRYPTION_KEY?.trim() || jwtAdminSecret,
    jwtClientExpiresIn: env.JWT_CLIENT_EXPIRES_IN ?? '30m',

    stripeSecretKey: req(env, 'STRIPE_SECRET_KEY'),
    stripeWebhookSecret: req(env, 'STRIPE_WEBHOOK_SECRET'),

    brevoApiKey: env.BREVO_API_KEY?.trim() || undefined,

    smtp: {
      host: env.SMTP_HOST || undefined,
      port: int(env, 'SMTP_PORT', 587, 1),
      secure: env.SMTP_SECURE === 'true',
      user: env.SMTP_USER || undefined,
      pass: env.SMTP_PASS || undefined,
      from: req(env, 'MAIL_FROM'),
    },

    cabinetNom: env.CABINET_NOM ?? 'Cabinet de massage',
    cabinetAdresse: env.CABINET_ADRESSE ?? '',
    cabinetSiret: env.CABINET_SIRET ?? '',
    cabinetTvaIntra: (env.CABINET_TVA_INTRA ?? '').replace(/\s+/g, '').toUpperCase(),
    cabinetEmail: env.CABINET_EMAIL ?? '',
    cabinetTelephone: env.CABINET_TELEPHONE ?? '',
    cabinetTimezone: env.CABINET_TIMEZONE ?? 'Europe/Paris',

    tvaMode: tvaMode as TvaMode,
    tvaTauxBps: tvaMode === 'FRANCHISE' ? 0 : int(env, 'TVA_TAUX_BPS', 2000),

    reservationPaiementEnLigne: env.RESERVATION_PAIEMENT_EN_LIGNE === 'true',
    bonsCadeauxEnLigne: env.BONS_CADEAUX_EN_LIGNE === 'true',
    slotStepMinutes: int(env, 'SLOT_STEP_MINUTES', 15, 5),
    delaiMinReservationMinutes: int(env, 'DELAI_MIN_RESERVATION_MINUTES', 60),
    horizonReservationJours: int(env, 'HORIZON_RESERVATION_JOURS', 90, 1),
    delaiModificationHeures: int(env, 'DELAI_MODIFICATION_HEURES', 24),
    paiementEnLigneTimeoutMinutes: int(env, 'PAIEMENT_EN_LIGNE_TIMEOUT_MINUTES', 30, 30),
    bonCadeauValiditeMois: int(env, 'BON_CADEAU_VALIDITE_MOIS', 12, 1),
    bonCadeauMinCents: int(env, 'BON_CADEAU_MIN_CENTS', 2000, 100),
    bonCadeauMaxCents: int(env, 'BON_CADEAU_MAX_CENTS', 100000, 100),
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
