import { dateIcs, echapper, genererIcs, plier } from './ics';

describe('iCalendar', () => {
  it('échappe les caractères spéciaux', () => {
    expect(echapper('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
  });

  it('formate les dates en UTC', () => {
    expect(dateIcs(new Date('2026-12-10T14:30:00.000Z'))).toBe('20261210T143000Z');
  });

  it('plie les lignes longues à 75 octets sans couper un caractère accentué', () => {
    const ligne = 'DESCRIPTION:' + 'é'.repeat(100);
    const plie = plier(ligne);
    for (const l of plie.split('\r\n')) expect(Buffer.byteLength(l)).toBeLessThanOrEqual(75);
    expect(plie.split('\r\n').map((l, i) => (i === 0 ? l : l.slice(1))).join('')).toBe(ligne);
  });

  it('produit un calendrier valide', () => {
    const ics = genererIcs('Agenda', 'Europe/Paris', [
      { uid: 'RES-1@test', debut: new Date('2026-12-10T10:00:00Z'), fin: new Date('2026-12-10T11:00:00Z'), titre: 'Massage, 60 min' },
    ]);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('SUMMARY:Massage\\, 60 min\r\n');
    expect(ics).toContain('DTSTART:20261210T100000Z\r\n');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
});
