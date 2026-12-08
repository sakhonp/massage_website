/**
 * Calculs monétaires en centimes entiers.
 * Le prix affiché est TTC ; HT et TVA s'en déduisent : HT = TTC / (1 + taux),
 * arrondi au centime, TVA = TTC - HT (la somme est donc toujours exacte).
 */
export interface Ventilation {
  tauxTvaBps: number;
  montantHTCents: number;
  montantTVACents: number;
  montantTTCCents: number;
}

export function ventilerTTC(ttcCents: number, tauxTvaBps: number): Ventilation {
  if (!Number.isInteger(ttcCents) || ttcCents < 0) throw new Error('Montant TTC invalide');
  if (!Number.isInteger(tauxTvaBps) || tauxTvaBps < 0) throw new Error('Taux de TVA invalide');
  const ht = Math.round((ttcCents * 10_000) / (10_000 + tauxTvaBps));
  return { tauxTvaBps, montantHTCents: ht, montantTVACents: ttcCents - ht, montantTTCCents: ttcCents };
}

export function euros(cents: number): string {
  return (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
}

export function tauxLisible(bps: number): string {
  return `${(bps / 100).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} %`;
}
