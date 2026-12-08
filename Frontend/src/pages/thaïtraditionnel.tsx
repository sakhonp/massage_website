import { CategorieSoins } from '../component/CategorieSoins';

// Durées et prix : chargés depuis l'API (carte du backend). Ici, uniquement les textes.
const DESCRIPTIONS: Record<number, string> = {
    30:
        "Une séance express idéale pour découvrir le massage thaï traditionnel ou dénouer rapidement les tensions accumulées sur le haut du corps, la nuque et les épaules grâce à des pressions ciblées.",
    60:
        "Le format classique complet des pieds à la tête : il combine pressions profondes le long des lignes énergétiques et étirements doux pour relancer la circulation et revitaliser tout le corps.",
    90:
        "Une séance approfondie qui laisse le temps de travailler lentement chaque groupe musculaire, de libérer les blocages tenaces et d'offrir un relâchement physique et mental durable.",
    120:
        "Le rituel intégral d'exception : une immersion complète dans la tradition thaïlandaise alliant travail précis des méridiens, étirements assistés profonds et relaxation absolue.",
};

export function Reservation1() {
    return (
        <CategorieSoins
            titre="Massage Thaï traditionnel"
            categorie="Thaï traditionnel"
            image="/ayurveda-thai-massage-at-spa-salon-health-care-concept.webp"
            descriptions={DESCRIPTIONS}
        />
    );
}

export default Reservation1;
