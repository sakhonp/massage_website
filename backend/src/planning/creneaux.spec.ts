import { calculerCreneaux, ParamsCreneaux } from './creneaux';
import { localToUtc } from '../common/time';

const ZONE = 'Europe/Paris';
const base = (p: Partial<ParamsCreneaux> = {}): ParamsCreneaux => ({
  date: '2027-03-09', // mardi
  zone: ZONE,
  plages: [{ debutMinutes: 600, finMinutes: 720 }], // 10:00-12:00
  dureeSoinMinutes: 60,
  battementMinutes: 15,
  stepMinutes: 15,
  occupees: [],
  notBefore: new Date('2000-01-01'),
  notAfter: new Date('2100-01-01'),
  ...p,
});
const heures = (p: ParamsCreneaux) => calculerCreneaux(p).map((c) => c.heure);

describe('calculerCreneaux', () => {
  it('propose tous les départs où le SOIN finit avant la fermeture', () => {
    expect(heures(base())).toEqual(['10:00', '10:15', '10:30', '10:45', '11:00']);
  });

  it('bloque la table pendant soin + battement', () => {
    const [c] = calculerCreneaux(base());
    expect((c.finBlocage.getTime() - c.debut.getTime()) / 60_000).toBe(75);
  });

  it('écarte les créneaux qui chevauchent une période occupée, battement compris', () => {
    // Occupé 11:00-12:00 : un soin à 10:00 (+15 battement) finit à 11:15 → refusé.
    const occupees = [{ debut: localToUtc('2027-03-09', 660, ZONE), fin: localToUtc('2027-03-09', 720, ZONE) }];
    expect(heures(base({ occupees }))).toEqual([]);
    // Sans battement, 10:00-11:00 serait accepté (bord à bord).
    expect(heures(base({ occupees, battementMinutes: 0 }))).toEqual(['10:00']);
  });

  it("accepte un créneau qui finit exactement quand l'occupation commence", () => {
    // Occupé 11:15-12:00 : soin 10:00-11:00 + battement → 11:15, bord à bord = OK.
    const occupees = [{ debut: localToUtc('2027-03-09', 675, ZONE), fin: localToUtc('2027-03-09', 720, ZONE) }];
    expect(heures(base({ occupees }))).toEqual(['10:00']);
  });

  it('gère plusieurs plages (pause déjeuner)', () => {
    const plages = [{ debutMinutes: 600, finMinutes: 690 }, { debutMinutes: 840, finMinutes: 900 }];
    expect(heures(base({ plages }))).toEqual(['10:00', '10:15', '10:30', '14:00']);
  });

  it('respecte le délai minimum avant réservation', () => {
    const notBefore = localToUtc('2027-03-09', 630, ZONE);
    expect(heures(base({ notBefore }))).toEqual(['10:30', '10:45', '11:00']);
  });

  it("calcule les bons instants UTC le jour du passage à l'heure d'été", () => {
    // 28/03/2027 : Paris passe de UTC+1 à UTC+2 à 2h. 10:00 locale = 08:00 UTC.
    const [c] = calculerCreneaux(base({ date: '2027-03-28' }));
    expect(c.debut.toISOString()).toBe('2027-03-28T08:00:00.000Z');
    const [d] = calculerCreneaux(base({ date: '2027-03-27' }));
    expect(d.debut.toISOString()).toBe('2027-03-27T09:00:00.000Z');
  });

  it('ne renvoie rien si le soin est plus long que la plage', () => {
    expect(heures(base({ dureeSoinMinutes: 180 }))).toEqual([]);
  });

  describe('passage (achat de bon cadeau, 15 min + 5 min de marge)', () => {
    const t = (m: number) => localToUtc('2027-03-09', m, ZONE);
    // Massage 10:00-11:00, pause de 20 min jusqu'à 11:20 ; plage 10:00-12:00.
    const massage = { debut: t(600), fin: t(680), finSoin: t(660), passage: false };
    const passage = (p: Partial<ParamsCreneaux> = {}) => base({ dureeSoinMinutes: 15, battementMinutes: 5, passage: true, ...p });

    it("se place dans la pause d'un massage", () => {
      expect(heures(passage({ occupees: [massage] }))).toEqual(['11:00', '11:15', '11:30', '11:45']);
    });

    it('ne chevauche jamais le massage lui-même', () => {
      expect(heures(passage({ occupees: [massage] }))).not.toContain('10:45');
    });

    it("laisse un massage réservable quand un passage occupe sa future pause", () => {
      // Passage 11:00-11:20 : un massage 10:00-11:00 reste possible (le passage tient dans sa pause).
      const p = { debut: t(660), fin: t(680), finSoin: t(675), passage: true };
      const h = heures(base({ plages: [{ debutMinutes: 600, finMinutes: 780 }], battementMinutes: 20, occupees: [p] }));
      expect(h).toContain('10:00');
      expect(h).not.toContain('10:15'); // 10:15-11:15 chevaucherait le passage
      expect(h).toContain('11:30'); // après la marge du passage (11:20)
    });

    it('deux passages ne se chevauchent pas (marge comprise)', () => {
      const p = { debut: t(600), fin: t(620), finSoin: t(615), passage: true };
      expect(heures(passage({ occupees: [p] }))[0]).toBe('10:30');
    });
  });
});
