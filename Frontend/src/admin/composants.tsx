import { useState } from 'react';
import { euros, heures } from '../api';
import { messageErreur } from '../api';
import { adminApi } from './apiAdmin';

export interface ClientPlanning {
    id: string;
    nom: string;
    email: string;
    telephone: string;
    seances: number;
    regulier: boolean;
    abonnement: { reference: string; minutesRestantes: number } | null;
}

export interface RdvPlanning {
    reference: string;
    date: string;
    heure: string;
    heureFin: string;
    soin: string;
    dureeMinutes: number;
    statut: 'EN_ATTENTE' | 'PAYE' | 'ANNULEE';
    modePaiement: 'SUR_PLACE' | 'EN_LIGNE';
    prixTTCCents: number;
    montantBonCents: number;
    resteAPayerCents: number;
    minutesAbonnement: number;
    client: ClientPlanning;
}

export function Message({ erreur, children }: { erreur?: boolean; children: React.ReactNode }) {
    return <p className={erreur ? 'esp-message esp-message-erreur' : 'esp-message'}>{children}</p>;
}

export function Chargement() {
    return <p className="esp-message">Chargement…</p>;
}

export function BadgesClient({ client }: { client: Pick<ClientPlanning, 'regulier' | 'seances' | 'abonnement'> }) {
    return (
        <>
            {client.regulier && <span className="esp-badge esp-badge-or" title={`${client.seances} séances`}>★ Régulier · {client.seances}</span>}
            {client.abonnement && <span className="esp-badge esp-badge-bleu">Abonné · {heures(client.abonnement.minutesRestantes)}</span>}
        </>
    );
}

export function StatutRdv({ r }: { r: RdvPlanning }) {
    if (r.statut === 'ANNULEE') return <span className="esp-badge esp-badge-gris">Annulé</span>;
    if (r.minutesAbonnement > 0) {
        return r.statut === 'PAYE' ? (
            <span className="esp-badge esp-badge-vert">Abonnement · {heures(r.minutesAbonnement)} déduite{r.minutesAbonnement > 60 ? 's' : ''}</span>
        ) : (
            <span className="esp-badge esp-badge-bleu">Abonnement · à valider après la séance</span>
        );
    }
    if (r.statut === 'PAYE') return <span className="esp-badge esp-badge-vert">Réglé</span>;
    return <span className="esp-badge esp-badge-orange">À encaisser · {euros(r.resteAPayerCents)}</span>;
}

/** Carte d'un rendez-vous, avec les actions « Encaisser » et « Annuler ». */
export function CarteRdv({ r, onChange }: { r: RdvPlanning; onChange: () => void }) {
    const [occupe, setOccupe] = useState(false);
    const [erreur, setErreur] = useState('');

    const action = async (chemin: string, question: string) => {
        if (!window.confirm(question)) return;
        setOccupe(true);
        setErreur('');
        try {
            await adminApi(`/reservations/${r.reference}/${chemin}`, { method: 'POST' });
            onChange();
        } catch (e) {
            setErreur(messageErreur(e));
        } finally {
            setOccupe(false);
        }
    };

    const encaissable = r.statut === 'EN_ATTENTE' && r.modePaiement === 'SUR_PLACE';
    return (
        <article className={`esp-carte esp-rdv ${r.statut === 'ANNULEE' ? 'esp-rdv-annule' : ''}`}>
            <div className="esp-rdv-heure">
                <strong>{r.heure}</strong>
                <span>{r.heureFin}</span>
            </div>
            <div className="esp-rdv-corps">
                <div className="esp-rdv-ligne">
                    <strong className="esp-rdv-client">{r.client.nom}</strong>
                    <BadgesClient client={r.client} />
                </div>
                <div className="esp-rdv-soin">{r.soin}</div>
                <div className="esp-rdv-contact">
                    <a href={`tel:${r.client.telephone.replace(/[^\d+]/g, '')}`}>📞 {r.client.telephone}</a>
                    <a href={`mailto:${r.client.email}`}>✉️ {r.client.email}</a>
                </div>
                <div className="esp-rdv-ligne">
                    <StatutRdv r={r} />
                    {r.montantBonCents > 0 && <span className="esp-badge esp-badge-gris">Bon cadeau −{euros(r.montantBonCents)}</span>}
                    <span className="esp-ref">{r.reference}</span>
                </div>
                {erreur && <Message erreur>{erreur}</Message>}
                {r.statut !== 'ANNULEE' && (
                    <div className="esp-actions">
                        {encaissable && r.minutesAbonnement > 0 && (
                            <button
                                className="esp-btn esp-btn-principal"
                                disabled={occupe}
                                onClick={() =>
                                    action(
                                        'valider-paiement',
                                        `Valider la séance de ${r.client.nom} ? ${heures(r.minutesAbonnement)} seront déduites de son abonnement.`,
                                    )
                                }
                            >
                                Séance effectuée · déduire {heures(r.minutesAbonnement)}
                            </button>
                        )}
                        {encaissable && r.minutesAbonnement === 0 && (
                            <button
                                className="esp-btn esp-btn-principal"
                                disabled={occupe}
                                onClick={() => action('valider-paiement', `Confirmer l'encaissement de ${euros(r.resteAPayerCents)} pour ${r.client.nom} ? La facture sera envoyée au client.`)}
                            >
                                Encaisser {euros(r.resteAPayerCents)}
                            </button>
                        )}
                        <button
                            className="esp-btn esp-btn-discret"
                            disabled={occupe}
                            onClick={() => action('annuler', `Annuler le rendez-vous de ${r.client.nom} (${r.heure}) ? Le client sera prévenu par e-mail.`)}
                        >
                            Annuler le RDV
                        </button>
                    </div>
                )}
            </div>
        </article>
    );
}

export function Pagination({ page, total, parPage = 50, onPage }: { page: number; total: number; parPage?: number; onPage: (p: number) => void }) {
    const pages = Math.max(1, Math.ceil(total / parPage));
    if (pages <= 1) return null;
    return (
        <div className="esp-pagination">
            <button className="esp-btn esp-btn-discret" disabled={page <= 1} onClick={() => onPage(page - 1)}>
                ← Précédent
            </button>
            <span>
                Page {page} / {pages}
            </span>
            <button className="esp-btn esp-btn-discret" disabled={page >= pages} onClick={() => onPage(page + 1)}>
                Suivant →
            </button>
        </div>
    );
}
