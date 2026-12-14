/**
 * Génération d'un calendrier iCalendar (RFC 5545), lu par Google Agenda,
 * Calendrier Apple (iPhone, Mac) et Outlook via « S'abonner à un agenda ».
 */

export interface EvenementIcs {
  uid: string;
  debut: Date;
  fin: Date;
  titre: string;
  description?: string;
  lieu?: string;
  modifieLe?: Date;
  /** TRANSPARENT = n'occupe pas l'agenda (affichage seulement). */
  transparent?: boolean;
}

/** Échappement des valeurs texte (RFC 5545 §3.3.11). */
export function echapper(texte: string): string {
  return texte.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Date UTC au format 20261210T143000Z. */
export function dateIcs(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Coupe les lignes à 75 octets (RFC 5545 §3.1) sans casser un caractère UTF-8. */
export function plier(ligne: string): string {
  const morceaux: string[] = [];
  let courant = '';
  let octets = 0;
  for (const c of ligne) {
    const n = Buffer.byteLength(c);
    const limite = morceaux.length === 0 ? 75 : 74; // les suites commencent par un espace
    if (octets + n > limite) {
      morceaux.push(courant);
      courant = '';
      octets = 0;
    }
    courant += c;
    octets += n;
  }
  morceaux.push(courant);
  return morceaux.join('\r\n ');
}

export function genererIcs(nomCalendrier: string, timezone: string, evenements: EvenementIcs[], maintenant = new Date()): string {
  const lignes = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sayfon Thaï Massage//Reservations//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${echapper(nomCalendrier)}`,
    `X-WR-TIMEZONE:${timezone}`,
    // Indication de fréquence de rafraîchissement (respectée par Apple et Outlook, pas par Google).
    'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
    'X-PUBLISHED-TTL:PT15M',
  ];
  for (const e of evenements) {
    lignes.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}`,
      `DTSTAMP:${dateIcs(maintenant)}`,
      `DTSTART:${dateIcs(e.debut)}`,
      `DTEND:${dateIcs(e.fin)}`,
      `SUMMARY:${echapper(e.titre)}`,
    );
    if (e.description) lignes.push(`DESCRIPTION:${echapper(e.description)}`);
    if (e.lieu) lignes.push(`LOCATION:${echapper(e.lieu)}`);
    if (e.modifieLe) lignes.push(`LAST-MODIFIED:${dateIcs(e.modifieLe)}`);
    lignes.push('STATUS:CONFIRMED', `TRANSP:${e.transparent ? 'TRANSPARENT' : 'OPAQUE'}`, 'END:VEVENT');
  }
  lignes.push('END:VCALENDAR');
  return lignes.map(plier).join('\r\n') + '\r\n';
}
