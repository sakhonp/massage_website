import { CategorieSoins } from '../component/CategorieSoins';

// Durée et prix : chargés depuis l'API (carte du backend). Ici, uniquement le texte.
const DESCRIPTIONS: Record<number, string> = {
    30:
        "Une initiation idéale pour une première visite : 30 minutes qui combinent les gestes essentiels de nos massages, pressions douces et étirements légers, pour découvrir l'univers du salon et relâcher les tensions du haut du corps.",
};

export function Reservation7() {
    return (
        <CategorieSoins
            titre="Massage découverte"
            categorie="Massage découverte"
            image="/ayurveda-thai-massage-at-spa-salon-health-care-concept.webp"
            descriptions={DESCRIPTIONS}
        />
    );
}

export default Reservation7;
