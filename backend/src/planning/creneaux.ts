/**
 * Calcul PUR des créneaux disponibles (aucun accès base) : testable unitairement.
 *
 * Règles :
 * - un créneau démarre à l'intérieur d'une plage d'ouverture, sur la grille
 *   `stepMinutes` à partir du début de la plage ;
 * - le SOIN doit se terminer avant la fin de la plage ; le battement qui suit
 *   peut déborder après la fermeture (rangement en fin de journée) ;
 * - la période bloquée = soin + battement du jour ; elle ne doit chevaucher
 *   aucune période occupée (réservation active ou blocage manuel) ;
 * - pas de créneau avant `notBefore` (délai minimum) ni après `notAfter`.
 */
import { addMinutes, formatHeure, localToUtc, overlaps } from '../common/time';

export interface Plage {
  debutMinutes: number;
  finMinutes: number;
}

export interface PeriodeOccupee {
  debut: Date;
  fin: Date;
}

export interface CreneauCalcule {
  heure: string; // HH:mm local
  debut: Date; // UTC
  fin: Date; // fin du soin
  finBlocage: Date; // fin du soin + battement
}

export interface ParamsCreneaux {
  date: string; // YYYY-MM-DD local
  zone: string;
  plages: Plage[];
  dureeSoinMinutes: number;
  battementMinutes: number;
  stepMinutes: number;
  occupees: PeriodeOccupee[];
  notBefore: Date;
  notAfter: Date;
}

export function calculerCreneaux(p: ParamsCreneaux): CreneauCalcule[] {
  const resultat: CreneauCalcule[] = [];
  const vus = new Set<number>();
  const plages = [...p.plages].sort((a, b) => a.debutMinutes - b.debutMinutes);

  for (const plage of plages) {
    for (let m = plage.debutMinutes; m + p.dureeSoinMinutes <= plage.finMinutes; m += p.stepMinutes) {
      const debut = localToUtc(p.date, m, p.zone);
      if (vus.has(debut.getTime())) continue; // heure ambiguë lors du passage à l'heure d'hiver
      const fin = addMinutes(debut, p.dureeSoinMinutes);
      const finBlocage = addMinutes(fin, p.battementMinutes);
      if (debut < p.notBefore || debut > p.notAfter) continue;
      if (p.occupees.some((o) => overlaps(debut, finBlocage, o.debut, o.fin))) continue;
      vus.add(debut.getTime());
      resultat.push({ heure: formatHeure(m), debut, fin, finBlocage });
    }
  }
  return resultat.sort((a, b) => a.debut.getTime() - b.debut.getTime());
}
