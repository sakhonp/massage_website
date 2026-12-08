import { DateTime } from 'luxon';

/** Jour ISO (1 = lundi … 7 = dimanche) d'une date locale YYYY-MM-DD. */
export function isoWeekday(dateLocale: string, zone: string): number {
  return parseLocalDate(dateLocale, zone).weekday;
}

export function parseLocalDate(dateLocale: string, zone: string): DateTime {
  const d = DateTime.fromISO(dateLocale, { zone });
  if (!d.isValid || !/^\d{4}-\d{2}-\d{2}$/.test(dateLocale)) {
    throw new Error(`Date invalide : ${dateLocale}`);
  }
  return d.startOf('day');
}

/**
 * Instant UTC correspondant à "dateLocale à minutesDepuisMinuit" dans le fuseau
 * du cabinet. Construit à partir de l'heure murale : correct les jours de
 * changement d'heure (contrairement à startOf('day').plus({ minutes })).
 */
export function localToUtc(dateLocale: string, minutesDepuisMinuit: number, zone: string): Date {
  const d = parseLocalDate(dateLocale, zone);
  const dt = DateTime.fromObject(
    { year: d.year, month: d.month, day: d.day, hour: Math.floor(minutesDepuisMinuit / 60), minute: minutesDepuisMinuit % 60 },
    { zone },
  );
  return dt.toUTC().toJSDate();
}

/** Bornes UTC [début, fin) de la journée locale. */
export function localDayBounds(dateLocale: string, zone: string): { start: Date; end: Date } {
  const d = parseLocalDate(dateLocale, zone);
  return { start: d.toUTC().toJSDate(), end: d.plus({ days: 1 }).toUTC().toJSDate() };
}

export function parseHeure(heure: string): number {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(heure);
  if (!m) throw new Error(`Heure invalide : ${heure}`);
  return Number(m[1]) * 60 + Number(m[2]);
}

export function formatHeure(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function addMinutes(d: Date, minutes: number): Date {
  return new Date(d.getTime() + minutes * 60_000);
}

/** Affichage local lisible, ex. "mardi 8 décembre 2026 à 14:00". */
export function formatLocal(d: Date, zone: string): string {
  return DateTime.fromJSDate(d, { zone }).setLocale('fr').toFormat("cccc d LLLL yyyy 'à' HH:mm");
}

export function toLocalParts(d: Date, zone: string): { date: string; heure: string } {
  const dt = DateTime.fromJSDate(d, { zone });
  return { date: dt.toFormat('yyyy-LL-dd'), heure: dt.toFormat('HH:mm') };
}

/** Deux intervalles semi-ouverts [a1, a2) et [b1, b2) se chevauchent-ils ? */
export function overlaps(a1: Date, a2: Date, b1: Date, b2: Date): boolean {
  return a1.getTime() < b2.getTime() && b1.getTime() < a2.getTime();
}
