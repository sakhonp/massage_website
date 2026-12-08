import { CategorieSoins } from '../component/CategorieSoins';

// Durées et prix : chargés depuis l'API (carte du backend). Ici, uniquement les textes.
const DESCRIPTIONS: Record<number, string> = {
    30:
        "Une séance ciblée associant la chaleur apaisante des pierres volcaniques et des huiles tièdes sur le dos, la nuque et les épaules pour dissoudre rapidement les tensions musculaires.",
    60:
        "L'alliance des manœuvres thaïlandaises, des huiles chaudes et des pierres de basalte placées sur les points clés pour diffuser une chaleur profonde et relâcher l'ensemble du corps.",
    90:
        "Un soin complet et enveloppant permettant d'alterner modelage aux pierres chaudes et pressions glissées aux huiles tièdes sur chaque groupe musculaire pour une détente intense.",
    120:
        "Le rituel signature d'exception : deux heures de soin associant pierres volcaniques, huiles chaudes parfumées et techniques thaïlandaises des pieds à la tête pour une régénération absolue.",
};

export function Reservation4() {
    return (
        <CategorieSoins
            titre="Massage Thaï aux huiles & pierres chaudes"
            categorie="Thaï aux huiles & pierres chaudes"
            image="/ayurveda-thai-massage-at-spa-salon-health-care-concept.webp"
            descriptions={DESCRIPTIONS}
        />
    );
}

export default Reservation4;
