import { CategorieSoins } from '../component/CategorieSoins';

// Durées et prix : chargés depuis l'API (carte du backend). Ici, uniquement les textes.
const DESCRIPTIONS: Record<number, string> = {
    30:
        "Un soin coup d'éclat express au Gua Sha : la pierre glisse le long des contours du visage, associée à des pressions douces sur les points d'acupression, pour défatiguer les traits et raviver immédiatement la luminosité du teint.",
    60:
        "Un modelage complet du visage, du cou et du décolleté alternant mains et pierre de Gua Sha : il stimule la microcirculation, relâche les tensions de la mâchoire et redonne souplesse, fraîcheur et fermeté à la peau.",
    90:
        "Le rituel visage le plus complet : drainage au Gua Sha, gestes liftants inspirés des traditions asiatiques et massage crânien prolongé, pour une détente absolue et un visage visiblement reposé.",
};

export function Reservation5() {
    return (
        <CategorieSoins
            titre="Massage visage au Gua Sha"
            categorie="Massage visage au Gua Sha"
            image="/ayurveda-thai-massage-at-spa-salon-health-care-concept.webp"
            descriptions={DESCRIPTIONS}
        />
    );
}

export default Reservation5;
