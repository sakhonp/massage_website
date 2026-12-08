import { useState } from 'react';
import { euros, heures, messageErreur } from '../api';
import { adminApi, dateCourte, dateHeure, telecharger, useCharge } from './apiAdmin';
import { BadgesClient, Chargement, Message, Pagination } from './composants';

interface ClientListe {
    id: string;
    nom: string;
    email: string;
    telephone: string;
    newsletter: boolean;
    seances: number;
    regulier: boolean;
    prochainRdv: string | null;
    totalEncaisseCents: number;
    abonnement: { reference: string; minutesRestantes: number } | null;
}

interface FicheClient {
    id: string;
    nom: string;
    email: string;
    telephone: string;
    newsletter: boolean;
    clientDepuis: string;
    seances: number;
    regulier: boolean;
    reservations: Array<{ reference: string; soin: string; date: string; heure: string; statut: string; resteAPayerCents: number; minutesAbonnement: number }>;
    abonnements: Array<{ reference: string; formule: string; statut: string; minutesRestantes: number; minutesTotal: number; dateExpiration: string | null }>;
    factures: Array<{ id: string; numero: string; libelle: string; montantCents: number; date: string }>;
    bonsAchetes: Array<{ referenceAchat: string; montantCents: number; statut: string; destinataire: string }>;
}

const STATUTS: Record<string, string> = { EN_ATTENTE: 'À encaisser', PAYE: 'Réglé', ANNULEE: 'Annulé', ACTIF: 'Actif', ANNULE: 'Annulé' };

export function Clients() {
    const [saisie, setSaisie] = useState('');
    const [recherche, setRecherche] = useState('');
    const [page, setPage] = useState(1);
    const [ouvert, setOuvert] = useState<string | null>(null);
    const { data, erreur } = useCharge(
        () => adminApi<{ total: number; items: ClientListe[] }>(`/clients?page=${page}${recherche ? `&q=${encodeURIComponent(recherche)}` : ''}`),
        `${recherche}|${page}`,
    );

    return (
        <>
            <form
                className="esp-barre"
                onSubmit={(e) => {
                    e.preventDefault();
                    setPage(1);
                    setRecherche(saisie.trim());
                }}
            >
                <input className="esp-recherche" type="search" placeholder="Nom, e-mail ou téléphone" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
                <button className="esp-btn esp-btn-principal" type="submit">
                    Rechercher
                </button>
            </form>
            {erreur && <Message erreur>{erreur}</Message>}
            {!data && !erreur && <Chargement />}
            {data && data.items.length === 0 && <Message>Aucun client trouvé.</Message>}
            {data?.items.map((c) => (
                <article key={c.id} className="esp-carte">
                    <button className="esp-carte-entete" onClick={() => setOuvert(ouvert === c.id ? null : c.id)} aria-expanded={ouvert === c.id}>
                        <div>
                            <div className="esp-rdv-ligne">
                                <strong>{c.nom}</strong>
                                <BadgesClient client={c} />
                            </div>
                            <div className="esp-detail">
                                {c.seances} séance{c.seances > 1 ? 's' : ''} · {euros(c.totalEncaisseCents)} encaissés
                                {c.prochainRdv && ` · prochain RDV ${dateHeure(c.prochainRdv)}`}
                            </div>
                        </div>
                        <span className="esp-chevron">{ouvert === c.id ? '▴' : '▾'}</span>
                    </button>
                    {ouvert === c.id && <DetailClient id={c.id} />}
                </article>
            ))}
            {data && <Pagination page={page} total={data.total} onPage={setPage} />}
        </>
    );
}

function DetailClient({ id }: { id: string }) {
    const { data: f, erreur } = useCharge(() => adminApi<FicheClient>(`/clients/${id}`), id);
    if (erreur) return <Message erreur>{erreur}</Message>;
    if (!f) return <Chargement />;
    return (
        <div className="esp-fiche">
            <div className="esp-rdv-contact">
                <a href={`tel:${f.telephone.replace(/[^\d+]/g, '')}`}>📞 {f.telephone}</a>
                <a href={`mailto:${f.email}`}>✉️ {f.email}</a>
            </div>
            <p className="esp-detail">
                Cliente depuis le {dateCourte(f.clientDepuis)} · newsletter : {f.newsletter ? 'oui' : 'non'}
            </p>

            {f.abonnements.length > 0 && (
                <>
                    <h4>Abonnements</h4>
                    {f.abonnements.map((a) => (
                        <div key={a.reference} className="esp-ligne">
                            <span>
                                {a.formule} · {a.reference}
                            </span>
                            <span>
                                {STATUTS[a.statut] ?? a.statut}
                                {a.statut === 'ACTIF' && ` · reste ${heures(a.minutesRestantes)}${a.dateExpiration ? ` · jusqu'au ${dateCourte(a.dateExpiration)}` : ''}`}
                            </span>
                        </div>
                    ))}
                </>
            )}

            <h4>Rendez-vous ({f.reservations.length})</h4>
            {f.reservations.length === 0 && <p className="esp-detail">Aucun.</p>}
            {f.reservations.map((r) => (
                <div key={r.reference} className="esp-ligne">
                    <span>
                        {new Date(`${r.date}T12:00:00`).toLocaleDateString('fr-FR')} {r.heure} · {r.soin}
                    </span>
                    <span>{r.minutesAbonnement > 0 && r.statut !== 'ANNULEE' ? 'Abonnement' : (STATUTS[r.statut] ?? r.statut)}</span>
                </div>
            ))}

            {f.factures.length > 0 && (
                <>
                    <h4>Factures</h4>
                    {f.factures.map((fa) => (
                        <div key={fa.id} className="esp-ligne">
                            <span>
                                {dateCourte(fa.date)} · {fa.numero} · {euros(fa.montantCents)}
                            </span>
                            <button className="esp-btn esp-btn-discret" onClick={() => telecharger(`/factures/${fa.id}/pdf`, `${fa.numero}.pdf`, true).catch((e) => window.alert(messageErreur(e)))}>
                                PDF
                            </button>
                        </div>
                    ))}
                </>
            )}

            {f.bonsAchetes.length > 0 && (
                <>
                    <h4>Bons cadeaux offerts</h4>
                    {f.bonsAchetes.map((b) => (
                        <div key={b.referenceAchat} className="esp-ligne">
                            <span>
                                {b.referenceAchat} · pour {b.destinataire}
                            </span>
                            <span>{euros(b.montantCents)}</span>
                        </div>
                    ))}
                </>
            )}
        </div>
    );
}

export default Clients;
