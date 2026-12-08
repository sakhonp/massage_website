import { Link } from 'react-router-dom';
import { dateLongue, euros } from '../api';
import { adminApi, useCharge } from './apiAdmin';
import { CarteRdv, Chargement, Message, type RdvPlanning } from './composants';

interface TableauDeBordData {
    date: string;
    rendezVousDuJour: RdvPlanning[];
    blocagesDuJour: Array<{ id: string; heure: string; heureFin: string; motif: string | null }>;
    aEncaisserAujourdhui: { nombre: number; totalCents: number };
    abonnementsEnAttente: number;
    recettesDuMois: { nombre: number; totalCents: number };
    rendezVousSeptJours: number;
}

export function TableauDeBord() {
    const { data, erreur, recharger } = useCharge(() => adminApi<TableauDeBordData>('/tableau-de-bord'), 'tdb');
    if (erreur) return <Message erreur>{erreur}</Message>;
    if (!data) return <Chargement />;

    const actifs = data.rendezVousDuJour;
    return (
        <>
            <h2 className="esp-titre">{dateLongue(data.date)}</h2>
            <div className="esp-indicateurs">
                <div className="esp-indicateur">
                    <span>Rendez-vous aujourd'hui</span>
                    <strong>{actifs.length}</strong>
                </div>
                <div className="esp-indicateur">
                    <span>À encaisser aujourd'hui</span>
                    <strong>{euros(data.aEncaisserAujourdhui.totalCents)}</strong>
                </div>
                <Link to="/espace/abonnements" className="esp-indicateur">
                    <span>Abonnements à activer</span>
                    <strong className={data.abonnementsEnAttente ? 'esp-alerte' : ''}>{data.abonnementsEnAttente}</strong>
                </Link>
                <Link to="/espace/ventes" className="esp-indicateur">
                    <span>Recettes du mois</span>
                    <strong>{euros(data.recettesDuMois.totalCents)}</strong>
                </Link>
            </div>

            <h3 className="esp-sous-titre">Rendez-vous du jour</h3>
            {data.blocagesDuJour.map((b) => (
                <div key={b.id} className="esp-carte esp-blocage">
                    ⛔ Bloqué {b.heure} → {b.heureFin}
                    {b.motif ? ` · ${b.motif}` : ''}
                </div>
            ))}
            {actifs.length === 0 ? (
                <Message>Aucun rendez-vous aujourd'hui. {data.rendezVousSeptJours > 0 && `${data.rendezVousSeptJours} dans les 7 prochains jours.`}</Message>
            ) : (
                actifs.map((r) => <CarteRdv key={r.reference} r={r} onChange={recharger} />)
            )}
            <Link to="/espace/planning" className="esp-lien">
                Voir le planning complet →
            </Link>
        </>
    );
}

export default TableauDeBord;
