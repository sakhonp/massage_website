import { CategorieSoins } from '../component/CategorieSoins';

// Durées et prix : chargés depuis l'API (carte du backend). Ici, uniquement les textes.
const DESCRIPTIONS: Record<number, string> = {
    30:
        "Un soin ciblé express pour libérer la nuque et les épaules, délier les mains et les avant-bras sollicités par l'écran et le quotidien, puis détendre les pieds fatigués.",
    60:
        "Une séance équilibrée de la tête aux pieds : massage crânien relaxant, travail en profondeur des trapèzes et des épaules, des bras jusqu'au bout des doigts, puis un massage des pieds pour dissiper la fatigue nerveuse.",
    90:
        "Le soin complet, sans se presser : chaque contracture de la nuque et des épaules est dénouée, les bras, les mains et les pieds sont longuement massés, et la séance se termine par un modelage apaisant du crâne et des tempes.",
};

export function Reservation6() {
    return (
        <CategorieSoins
            titre="Massage tête, bras, épaules, mains & pieds"
            categorie="Tête, bras, épaules & mains"
            descriptions={DESCRIPTIONS}
        />
    );
}

export default Reservation6;
