import { CategorieSoins } from '../component/CategorieSoins';

// Durées et prix : chargés depuis l'API (carte du backend). Ici, uniquement les textes.
const DESCRIPTIONS: Record<number, string> = {
    30:
        "Une pause détente express associant la chaleur enveloppante des huiles tièdes à des manœuvres fluides sur le dos, la nuque et les épaules pour apaiser rapidement les tensions.",
    60:
        "L'alliance des pressions thaïlandaises et des huiles chaudes appliquées sur l'ensemble du corps pour dénouer les muscles en profondeur, nourrir la peau et procurer un bien-être immédiat.",
    90:
        "Un soin enveloppant et profond où la chaleur des huiles permet d'insister lentement sur chaque zone tendue, favorisant un relâchement musculaire complet et une évasion sensorielle durable.",
    120:
        "Le rituel absolu aux huiles chaudes : deux heures de manœuvres fluides, de pressions glissées et d'étirements doux des pieds à la tête pour une régénération totale du corps et de l'esprit.",
};

export function Reservation2() {
    return (
        <CategorieSoins
            titre="Massage Thaï aux huiles chaudes"
            categorie="Thaï aux huiles chaudes"
            image="/ayurveda-thai-massage-at-spa-salon-health-care-concept.webp"
            descriptions={DESCRIPTIONS}
        />
    );
}

export default Reservation2;
