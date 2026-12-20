import { CategorieSoins } from '../component/CategorieSoins';

// Durées et prix : chargés depuis l'API (carte du backend). Ici, uniquement les textes.
// Soin de bien-être non thérapeutique : ne pas promettre de soigner ou de traiter.
const DESCRIPTIONS: Record<number, string> = {
    30:
        "Une parenthèse express pour les pieds : pressions du pouce sur la voûte plantaire, étirements doux des orteils et des chevilles, pour des pieds légers et détendus.",
    60:
        "La réflexologie thaïe traditionnelle : un travail précis et rythmé de la plante des pieds jusqu'aux mollets, alliant pressions, lissages et étirements pour alléger les jambes et relâcher tout le corps.",
    90:
        "Le soin complet, sans se presser : une longue séance de réflexologie des pieds et du bas des jambes, puis un massage des mollets pour une sensation de légèreté durable.",
};

export function Reservation3() {
    return (
        <CategorieSoins
            titre="Réflexologie plantaire"
            categorie="Réflexologie plantaire"
            descriptions={DESCRIPTIONS}
        />
    );
}

export default Reservation3;
