import { randomInt } from 'node:crypto';

/** Alphabet sans caractères ambigus (0/O, 1/I/L). */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Référence de réservation : RES-482910 (6 chiffres, aléatoire cryptographique). */
export function genererReferenceReservation(): string {
  return `RES-${randomInt(100_000, 1_000_000)}`;
}

/** Référence de commande d'un bon cadeau (non secrète) : BON-7K3M9Q. */
export function genererReferenceAchatBon(): string {
  return `BON-${randomChars(6)}`;
}

/**
 * Code cadeau SECRET (c'est de l'argent) : 12 caractères parmi 31,
 * soit ~59 bits d'entropie. Format XXXX-XXXX-XXXX.
 */
export function genererCodeCadeau(): string {
  const c = randomChars(12);
  return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}`;
}

/** Normalise une saisie utilisateur : majuscules, sans espaces, tirets remis. */
export function normaliserCodeCadeau(saisie: string): string {
  const brut = saisie.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (brut.length !== 12) return brut;
  return `${brut.slice(0, 4)}-${brut.slice(4, 8)}-${brut.slice(8, 12)}`;
}

function randomChars(n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) s += ALPHABET[randomInt(0, ALPHABET.length)];
  return s;
}
