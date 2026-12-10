/**
 * Codes à usage unique basés sur le temps (TOTP, RFC 6238) : ceux des
 * applications Google Authenticator, Microsoft Authenticator, 1Password…
 * HMAC-SHA1, pas de 30 s, 6 chiffres (paramètres par défaut de ces applications).
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const PAS_SECONDES = 30;

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let valeur = 0;
  let out = '';
  for (const octet of buf) {
    valeur = (valeur << 8) | octet;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(valeur >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(valeur << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const propre = s.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let valeur = 0;
  const out: number[] = [];
  for (const c of propre) {
    valeur = (valeur << 5) | BASE32.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      out.push((valeur >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Nouveau secret aléatoire (160 bits, recommandé par la RFC 4226). */
export function genererSecret(): string {
  return base32Encode(randomBytes(20));
}

export function pasCourant(date = Date.now()): number {
  return Math.floor(date / 1000 / PAS_SECONDES);
}

export function codePourPas(secret: Buffer, pas: number, chiffres = 6): string {
  const compteur = Buffer.alloc(8);
  compteur.writeBigUInt64BE(BigInt(pas));
  const hmac = createHmac('sha1', secret).update(compteur).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binaire = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(binaire % 10 ** chiffres).padStart(chiffres, '0');
}

/**
 * Pas acceptés autour de l'heure courante : un code reste valable environ 1 min 30
 * après sa disparition de l'écran (3 pas de 30 s), et 30 s d'avance sont tolérées
 * (horloge du téléphone en avance). L'anti-rejeu empêche toujours de réutiliser un code.
 */
export const TOLERANCE_PASSE = 3;
export const TOLERANCE_FUTUR = 1;

/**
 * Vérifie un code en tolérant le délai de saisie et le décalage d'horloge du téléphone.
 * Renvoie le pas accepté (à mémoriser pour refuser le rejeu du même code), ou null.
 */
export function verifierCode(secretBase32: string, code: string, opts: { date?: number; dernierPas?: number | null } = {}): number | null {
  const saisi = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(saisi)) return null;
  const secret = base32Decode(secretBase32);
  const maintenant = pasCourant(opts.date);
  for (let pas = maintenant - TOLERANCE_PASSE; pas <= maintenant + TOLERANCE_FUTUR; pas++) {
    if (opts.dernierPas != null && pas <= opts.dernierPas) continue; // code déjà utilisé
    const attendu = Buffer.from(codePourPas(secret, pas));
    if (timingSafeEqual(attendu, Buffer.from(saisi))) return pas;
  }
  return null;
}

/** URL à encoder en QR code pour l'application d'authentification. */
export function urlOtpauth(secretBase32: string, compte: string, emetteur: string): string {
  const label = encodeURIComponent(`${emetteur}:${compte}`);
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${encodeURIComponent(emetteur)}&algorithm=SHA1&digits=6&period=${PAS_SECONDES}`;
}

// ─── Chiffrement du secret en base (AES-256-GCM) ────────────────────────────
// Une fuite de la base seule ne suffit pas à générer des codes : la clé vient
// de l'environnement du serveur.

function cle(materiau: string): Buffer {
  return createHash('sha256').update(`totp:${materiau}`).digest();
}

export function chiffrer(texte: string, materiauCle: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', cle(materiauCle), iv);
  const chiffre = Buffer.concat([c.update(texte, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), chiffre.toString('base64')].join('.');
}

export function dechiffrer(paquet: string, materiauCle: string): string {
  const [v, iv, tag, data] = paquet.split('.');
  if (v !== 'v1') throw new Error('Format de secret inconnu');
  const d = createDecipheriv('aes-256-gcm', cle(materiauCle), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
}
