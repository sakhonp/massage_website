import { base32Decode, base32Encode, chiffrer, codePourPas, dechiffrer, genererSecret, verifierCode } from './totp';

// Vecteurs officiels RFC 6238 (annexe B), SHA-1, secret ASCII "12345678901234567890".
const SECRET = Buffer.from('12345678901234567890');
const VECTEURS: Array<[number, string]> = [
  [59, '94287082'],
  [1111111109, '07081804'],
  [1111111111, '14050471'],
  [1234567890, '89005924'],
  [2000000000, '69279037'],
  [20000000000, '65353130'],
];

describe('TOTP (RFC 6238)', () => {
  it.each(VECTEURS)('t=%i → %s', (t, attendu) => {
    expect(codePourPas(SECRET, Math.floor(t / 30), 8)).toBe(attendu);
  });

  it('base32 aller-retour', () => {
    expect(base32Decode(base32Encode(SECRET))).toEqual(SECRET);
    expect(base32Encode(SECRET)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  });

  it('accepte le code jusqu’à 1 min 30 après sa période et 30 s d’avance, refuse au-delà', () => {
    const secret = genererSecret();
    const t = 1_800_000_000_000;
    const code = codePourPas(base32Decode(secret), Math.floor(t / 30_000));
    expect(verifierCode(secret, code, { date: t })).not.toBeNull();
    expect(verifierCode(secret, code, { date: t + 30_000 })).not.toBeNull();
    expect(verifierCode(secret, code, { date: t + 90_000 })).not.toBeNull();
    expect(verifierCode(secret, code, { date: t + 120_000 })).toBeNull();
    expect(verifierCode(secret, code, { date: t - 30_000 })).not.toBeNull();
    expect(verifierCode(secret, code, { date: t - 60_000 })).toBeNull();
    expect(verifierCode(secret, '000000x', { date: t })).toBeNull();
  });

  it('refuse le rejeu d’un code déjà utilisé', () => {
    const secret = genererSecret();
    const t = 1_800_000_000_000;
    const code = codePourPas(base32Decode(secret), Math.floor(t / 30_000));
    const pas = verifierCode(secret, code, { date: t });
    expect(verifierCode(secret, code, { date: t, dernierPas: pas })).toBeNull();
  });

  it('chiffre le secret (AES-GCM) et détecte une mauvaise clé', () => {
    const paquet = chiffrer('JBSWY3DPEHPK3PXP', 'cle-a');
    expect(paquet).not.toContain('JBSWY3DPEHPK3PXP');
    expect(dechiffrer(paquet, 'cle-a')).toBe('JBSWY3DPEHPK3PXP');
    expect(() => dechiffrer(paquet, 'cle-b')).toThrow();
  });
});
