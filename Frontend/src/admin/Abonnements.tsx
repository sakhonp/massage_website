import { useState } from 'react';
import { euros, heures, messageErreur } from '../api';
import { adminApi, dateCourte, dateHeure, useCharge } from './apiAdmin';
import { Chargement, Message, Pagination } from './composants';

interface AbonnementListe {
    id: string;
    reference: string;
    formuleNom: string;
    minutesTotal: number;
    minutesRestantes: number;
    minutesReservees: number;
    prixTTCCents: number;
    titulaireNom: string;
    titulaireTelephone: string;
    statut: 'EN_ATTENTE' | 'ACTIF' | 'ANNULE';
    dateActivation: string | null;
    dateExpiration: string | null;
    createdAt: string;
    client: { email: string };
}

interface DetailAbonnement {
    utilisations: Array<{ id: string; minutes: number; statut: string; createdAt: string; reservation: { reference: string; debut: string; soinNom: string } }>;
}

const FILTRES = [
    { valeur: 'EN_ATTENTE', label: 'À activer' },
    { valeur: 'ACTIF', label: 'Actifs' },
    { valeur: '', label: 'Tous' },
];

export function Abonnements() {
    const [statut, setStatut] = useState('EN_ATTENTE');
    const [page, setPage] = useState(1);
    const { data, erreur, recharger } = useCharge(
        () => adminApi<{ total: number; items: AbonnementListe[] }>(`/abonnements?page=${page}${statut ? `&statut=${statut}` : ''}`),
        `${statut}|${page}`,
    );

    return (
        <>
            <div className="esp-segment esp-segment-large">
                {FILTRES.map((f) => (
                    <button
                        key={f.valeur}
                        className={statut === f.valeur ? 'actif' : ''}
                        onClick={() => {
                            setStatut(f.valeur);
                            setPage(1);
                        }}
                    >
                        {f.label}
                    </button>
                ))}
            </div>
            {statut === 'EN_ATTENTE' && (
                <p className="esp-texte">Demandes faites sur le site, à régler au salon. Activez l'abonnement au moment de l'encaissement : il sera valable un an et le client recevra sa facture.</p>
            )}
            {erreur && <Message erreur>{erreur}</Message>}
            {!data && !erreur && <Chargement />}
            {data && data.items.length === 0 && <Message>Aucun abonnement.</Message>}
            {data?.items.map((a) => <CarteAbonnement key={a.id} a={a} onChange={recharger} />)}
            {data && <Pagination page={page} total={data.total} onPage={setPage} />}
        </>
    );
}

function CarteAbonnement({ a, onChange }: { a: AbonnementListe; onChange: () => void }) {
    const [occupe, setOccupe] = useState(false);
    const [erreur, setErreur] = useState('');
    const [historique, setHistorique] = useState<DetailAbonnement | null>(null);

    const action = async (chemin: string, question: string) => {
        if (!window.confirm(question)) return;
        setOccupe(true);
        setErreur('');
        try {
            await adminApi(`/abonnements/${a.reference}/${chemin}`, { method: 'POST' });
            onChange();
        } catch (e) {
            setErreur(messageErreur(e));
        } finally {
            setOccupe(false);
        }
    };

    const voirHistorique = async () => {
        if (historique) return setHistorique(null);
        try {
            setHistorique(await adminApi<DetailAbonnement>(`/abonnements/${a.reference}`));
        } catch (e) {
            setErreur(messageErreur(e));
        }
    };

    const utilise = a.minutesTotal - a.minutesRestantes;
    return (
        <article className="esp-carte">
            <div className="esp-rdv-ligne">
                <strong>{a.titulaireNom}</strong>
                <span className={`esp-badge ${a.statut === 'ACTIF' ? 'esp-badge-vert' : a.statut === 'EN_ATTENTE' ? 'esp-badge-orange' : 'esp-badge-gris'}`}>
                    {a.statut === 'ACTIF' ? 'Actif' : a.statut === 'EN_ATTENTE' ? 'À encaisser' : 'Annulé'}
                </span>
                <span className="esp-ref">{a.reference}</span>
            </div>
            <div className="esp-detail">
                {a.formuleNom} · {euros(a.prixTTCCents)} · demandé le {dateCourte(a.createdAt)}
            </div>
            <div className="esp-rdv-contact">
                <a href={`tel:${a.titulaireTelephone.replace(/[^\d+]/g, '')}`}>📞 {a.titulaireTelephone}</a>
                <a href={`mailto:${a.client.email}`}>✉️ {a.client.email}</a>
            </div>
            {a.statut === 'ACTIF' && (
                <>
                    <div className="esp-jauge" aria-label={`${heures(utilise)} utilisées sur ${heures(a.minutesTotal)}`}>
                        <div style={{ width: `${(utilise / a.minutesTotal) * 100}%` }} />
                    </div>
                    <div className="esp-detail">
                        Reste <strong>{heures(a.minutesRestantes)}</strong> sur {heures(a.minutesTotal)}
                        {a.minutesReservees > 0 && <> (dont {heures(a.minutesReservees)} réservée{a.minutesReservees > 60 ? 's' : ''} pour des séances à venir)</>} · valable
                        jusqu'au {a.dateExpiration ? dateCourte(a.dateExpiration) : '—'}
                    </div>
                </>
            )}
            {erreur && <Message erreur>{erreur}</Message>}
            <div className="esp-actions">
                {a.statut === 'EN_ATTENTE' && (
                    <>
                        <button
                            className="esp-btn esp-btn-principal"
                            disabled={occupe}
                            onClick={() => action('valider-paiement', `Confirmer l'encaissement de ${euros(a.prixTTCCents)} et activer l'abonnement de ${a.titulaireNom} pour un an ?`)}
                        >
                            Encaissé · activer
                        </button>
                        <button className="esp-btn esp-btn-discret" disabled={occupe} onClick={() => action('annuler', `Annuler la demande d'abonnement de ${a.titulaireNom} ?`)}>
                            Annuler la demande
                        </button>
                    </>
                )}
                {a.statut === 'ACTIF' && (
                    <button className="esp-btn esp-btn-discret" onClick={voirHistorique}>
                        {historique ? 'Masquer les séances' : 'Voir les séances'}
                    </button>
                )}
            </div>
            {historique && (
                <div className="esp-fiche">
                    {historique.utilisations.length === 0 && <p className="esp-detail">Aucune séance pour l'instant.</p>}
                    {historique.utilisations.map((u) => (
                        <div key={u.id} className="esp-ligne">
                            <span>
                                {dateHeure(u.reservation.debut)} · {u.reservation.soinNom}
                            </span>
                            <span>{u.statut === 'RECREDITEE' ? `annulée (+${heures(u.minutes)})` : `−${heures(u.minutes)}`}</span>
                        </div>
                    ))}
                </div>
            )}
        </article>
    );
}

export default Abonnements;
