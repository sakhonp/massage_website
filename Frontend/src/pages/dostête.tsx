import { CategorieSoins } from '../component/CategorieSoins';

// Durées et prix : chargés depuis l'API (carte du backend). Ici, uniquement les textes.
const DESCRIPTIONS: Record<number, string> = {
    30:
        "Un soin ciblé express pour libérer la nuque et les épaules, apaiser le cuir chevelu et délier les mains et les avant-bras sollicités par l'écran et le quotidien.",
    60:
        "Une séance équilibrée sur tout le haut du corps : massage crânien relaxant, travail en profondeur des trapèzes et des épaules, puis des bras jusqu'au bout des doigts pour dissiper la fatigue nerveuse.",
    90:
        "Le soin complet du haut du corps, sans se presser : chaque contracture de la nuque et des épaules est dénouée, les bras et les mains sont longuement massés, et la séance se termine par un modelage apaisant du crâne et des tempes.",
};

export function Reservation6() {
    return (
        <CategorieSoins
            titre="Massage tête, bras, épaules & mains"
            categorie="Tête, bras, épaules & mains"
            image="/ayurveda-thai-massage-at-spa-salon-health-care-concept.webp"
            descriptions={DESCRIPTIONS}
        />
    );
}

export default Reservation6;
