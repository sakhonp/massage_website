import { useState } from 'react';
import { aujourdhuiLocal, messageErreur } from '../api';
import { adminApi, ajouterJours, jourCourt, lundi, useCharge } from './apiAdmin';
import { CarteRdv, Chargement, Message, type RdvPlanning } from './composants';

interface Blocage {
    id: string;
    motif: string | null;
    date: string;
    heure: string;
    dateFin: string;
    heureFin: string;
}

interface PlanningData {
    reservations: RdvPlanning[];
    blocages: Blocage[];
}

export function Planning() {
    const [vue, setVue] = useState<'jour' | 'semaine'>('jour');
    const [jour, setJour] = useState(aujourdhuiLocal());
    const [voirAnnules, setVoirAnnules] = useState(false);
    const [formBlocage, setFormBlocage] = useState(false);

    const du = vue === 'jour' ? jour : lundi(jour);
    const au = vue === 'jour' ? jour : ajouterJours(du, 6);
    const { data, erreur, recharger } = useCharge(
        () => adminApi<PlanningData>(`/planning?du=${du}&au=${au}&inclureAnnulees=${voirAnnules}`),
        `${du}|${au}|${voirAnnules}`,
    );

    const pas = vue === 'jour' ? 1 : 7;
    const jours = vue === 'jour' ? [du] : Array.from({ length: 7 }, (_, i) => ajouterJours(du, i));

    const supprimerBlocage = async (b: Blocage) => {
        if (!window.confirm(`Supprimer le blocage du ${jourCourt(b.date)} (${b.heure} → ${b.heureFin}) ? Les créneaux redeviendront réservables.`)) return;
        try {
            await adminApi(`/blocages/${b.id}`, { method: 'DELETE' });
            recharger();
        } catch (e) {
            window.alert(messageErreur(e));
        }
    };

    return (
        <>
            <div className="esp-barre">
                <div className="esp-segment">
                    <button className={vue === 'jour' ? 'actif' : ''} onClick={() => setVue('jour')}>
                        Jour
                    </button>
                    <button className={vue === 'semaine' ? 'actif' : ''} onClick={() => setVue('semaine')}>
                        Semaine
                    </button>
                </div>
                <div className="esp-navdate">
                    <button className="esp-btn esp-btn-discret" aria-label="Précédent" onClick={() => setJour(ajouterJours(jour, -pas))}>
                        ←
                    </button>
                    <input type="date" value={jour} onChange={(e) => e.target.value && setJour(e.target.value)} />
                    <button className="esp-btn esp-btn-discret" aria-label="Suivant" onClick={() => setJour(ajouterJours(jour, pas))}>
                        →
                    </button>
                    <button className="esp-btn esp-btn-discret" onClick={() => setJour(aujourdhuiLocal())}>
                        Aujourd'hui
                    </button>
                </div>
            </div>
            <div className="esp-barre">
                <label className="esp-case">
                    <input type="checkbox" checked={voirAnnules} onChange={(e) => setVoirAnnules(e.target.checked)} /> Afficher les annulés
                </label>
                <button className="esp-btn esp-btn-secondaire" onClick={() => setFormBlocage((v) => !v)}>
                    {formBlocage ? 'Fermer' : '⛔ Bloquer une période'}
                </button>
            </div>

            {formBlocage && (
                <FormBlocage
                    jour={jour}
                    onCree={() => {
                        setFormBlocage(false);
                        recharger();
                    }}
                />
            )}

            {erreur && <Message erreur>{erreur}</Message>}
            {!data && !erreur && <Chargement />}
            {data &&
                jours.map((j) => {
                    const rdv = data.reservations.filter((r) => r.date === j);
                    const blocages = data.blocages.filter((b) => b.date <= j && b.dateFin >= j);
                    if (vue === 'semaine' && rdv.length === 0 && blocages.length === 0) return null;
                    return (
                        <section key={j}>
                            <h3 className="esp-sous-titre">
                                {jourCourt(j)} <span className="esp-compte">{rdv.filter((r) => r.statut !== 'ANNULEE').length} RDV</span>
                            </h3>
                            {blocages.map((b) => (
                                <div key={b.id} className="esp-carte esp-blocage">
                                    <span>
                                        ⛔ Bloqué {b.date === b.dateFin ? `${b.heure} → ${b.heureFin}` : `du ${jourCourt(b.date)} ${b.heure} au ${jourCourt(b.dateFin)} ${b.heureFin}`}
                                        {b.motif ? ` · ${b.motif}` : ''}
                                    </span>
                                    <button className="esp-btn esp-btn-discret" onClick={() => supprimerBlocage(b)}>
                                        Supprimer
                                    </button>
                                </div>
                            ))}
                            {rdv.length === 0 && blocages.length === 0 && <Message>Aucun rendez-vous.</Message>}
                            {rdv.map((r) => (
                                <CarteRdv key={r.reference} r={r} onChange={recharger} />
                            ))}
                        </section>
                    );
                })}
            {data && vue === 'semaine' && data.reservations.length === 0 && data.blocages.length === 0 && <Message>Aucun rendez-vous cette semaine.</Message>}
        </>
    );
}

function FormBlocage({ jour, onCree }: { jour: string; onCree: () => void }) {
    const [dateDebut, setDateDebut] = useState(jour);
    const [heureDebut, setHeureDebut] = useState('11:00');
    const [dateFin, setDateFin] = useState(jour);
    const [heureFin, setHeureFin] = useState('19:30');
    const [motif, setMotif] = useState('');
    const [erreur, setErreur] = useState('');

    const envoyer = async (e: React.FormEvent) => {
        e.preventDefault();
        setErreur('');
        try {
            await adminApi('/blocages', { method: 'POST', body: { dateDebut, heureDebut, dateFin, heureFin, motif: motif.trim() || undefined } });
            onCree();
        } catch (err) {
            setErreur(messageErreur(err));
        }
    };

    return (
        <form className="esp-carte esp-form" onSubmit={envoyer}>
            <p className="esp-texte">Congés, pause, formation… Les clients ne pourront plus réserver sur cette période.</p>
            <div className="esp-grille-2">
                <label className="esp-champ">
                    <span>Du</span>
                    <input type="date" required value={dateDebut} onChange={(e) => setDateDebut(e.target.value)} />
                </label>
                <label className="esp-champ">
                    <span>à</span>
                    <input type="time" required step={900} value={heureDebut} onChange={(e) => setHeureDebut(e.target.value)} />
                </label>
                <label className="esp-champ">
                    <span>Au</span>
                    <input type="date" required value={dateFin} onChange={(e) => setDateFin(e.target.value)} />
                </label>
                <label className="esp-champ">
                    <span>à</span>
                    <input type="time" required step={900} value={heureFin} onChange={(e) => setHeureFin(e.target.value)} />
                </label>
            </div>
            <label className="esp-champ">
                <span>Motif (facultatif, non visible des clients)</span>
                <input type="text" maxLength={255} value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Ex : congés" />
            </label>
            {erreur && <Message erreur>{erreur}</Message>}
            <button type="submit" className="esp-btn esp-btn-principal">
                Bloquer cette période
            </button>
        </form>
    );
}

export default Planning;
