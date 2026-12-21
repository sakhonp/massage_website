/** Les catégories de la carte : `categorie` doit correspondre exactement à celle du backend (seed). */
export const CATEGORIES = [
    { nom: 'Découverte', categorie: 'Massage découverte', path: '/reservation7' },
    { nom: 'Thaï traditionnel', categorie: 'Thaï traditionnel', path: '/reservation1' },
    { nom: 'Thaï aux huiles chaudes', categorie: 'Thaï aux huiles chaudes', path: '/reservation2' },
    { nom: 'Huiles & pierres chaudes', categorie: 'Thaï aux huiles & pierres chaudes', path: '/reservation4' },
    { nom: 'Visage au Gua Sha', categorie: 'Massage visage au Gua Sha', path: '/reservation5' },
    { nom: 'Tête, bras, épaules & mains', categorie: 'Tête, bras, épaules & mains', path: '/reservation6' },
    { nom: 'Réflexologie plantaire', categorie: 'Réflexologie plantaire', path: '/reservation3' },
];

/** Données de sélection transmises à la page /commander. */
export interface SelectionSoin {
    soinId: number;
    soin: string;
    dureeMinutes: number;
    prixTTCCents: number;
    /** Passage de 15 min pour acheter un bon cadeau (pas de prix, ni bon cadeau, ni abonnement). */
    passage?: boolean;
}

/** Catégorie du passage « Achat bon cadeau » : doit correspondre au backend (seed). */
export const CATEGORIE_PASSAGE = 'Achat bon cadeau';
