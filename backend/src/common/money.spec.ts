import { ventilerTTC } from './money';
import { genererCodeCadeau, genererReferenceReservation, normaliserCodeCadeau } from './codes';

describe('ventilerTTC', () => {
  it('ventile 75,00 € TTC à 20 %', () => {
    expect(ventilerTTC(7500, 2000)).toEqual({ tauxTvaBps: 2000, montantHTCents: 6250, montantTVACents: 1250, montantTTCCents: 7500 });
  });

  it('HT + TVA = TTC au centime près, quel que soit le montant', () => {
    for (let ttc = 0; ttc < 20_000; ttc += 7) {
      const v = ventilerTTC(ttc, 2000);
      expect(v.montantHTCents + v.montantTVACents).toBe(ttc);
    }
  });

  it('franchise : TVA nulle', () => {
    expect(ventilerTTC(5000, 0)).toMatchObject({ montantHTCents: 5000, montantTVACents: 0 });
  });
});

describe('codes', () => {
  it('référence au format RES-xxxxxx', () => {
    for (let i = 0; i < 100; i++) expect(genererReferenceReservation()).toMatch(/^RES-\d{6}$/);
  });

  it('code cadeau au format XXXX-XXXX-XXXX et normalisation de la saisie', () => {
    const c = genererCodeCadeau();
    expect(c).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(normaliserCodeCadeau(` ${c.replace(/-/g, ' ').toLowerCase()} `)).toBe(c);
  });
});
