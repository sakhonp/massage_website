import { useState } from 'react';
import { aujourdhuiLocal, euros, messageErreur } from '../api';
import { adminApi, telecharger, useCharge } from './apiAdmin';
import { Chargement, Message } from './composants';

interface Ligne {
    date: string;
    numeroFacture: string;
    factureId: string;
    client: string;
    nature: string;
    reference: string | null;
    moyenLibelle: string;
    montantCents: number;
}

interface VentesData {
    lignes: Ligne[];
    totalCents: number;
    nombre: number;
    parMoyen: Array<{ moyen: string; totalCents: number }>;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function periodes() {
    const n = new Date();
    return {
        mois: { du: iso(new Date(n.getFullYear(), n.getMonth(), 1)), au: iso(new Date(n.getFullYear(), n.getMonth() + 1, 0)), label: 'Ce mois-ci' },
        moisDernier: { du: iso(new Date(n.getFullYear(), n.getMonth() - 1, 1)), au: iso(new Date(n.getFullYear(), n.getMonth(), 0)), label: 'Mois dernier' },
        annee: { du: `${n.getFullYear()}-01-01`, au: `${n.getFullYear()}-12-31`, label: 'Cette année' },
    };
}

/** Livre des recettes : tous les encaissements de la période, exportables pour la comptabilité. */
export function Ventes() {
    const P = periodes();
    const [du, setDu] = useState(P.mois.du);
    const [au, setAu] = useState(P.mois.au);
    const [export_, setExport] = useState('');
    const { data, erreur } = useCharge(() => adminApi<VentesData>(`/ventes?du=${du}&au=${au}`), `${du}|${au}`);

    const exporter = async (format: 'xlsx' | 'pdf') => {
        setExport(format);
        try {
            await telecharger(`/ventes/export.${format}?du=${du}&au=${au}`, `livre-des-recettes_${du}_${au}.${format}`);
        } catch (e) {
            window.alert(messageErreur(e));
        } finally {
            setExport('');
        }
    };

    return (
        <>
            <div className="esp-segment esp-segment-large">
                {Object.values(P).map((p) => (
                    <button
                        key={p.label}
                        className={du === p.du && au === p.au ? 'actif' : ''}
                        onClick={() => {
                            setDu(p.du);
                            setAu(p.au);
                        }}
                    >
                        {p.label}
                    </button>
                ))}
            </div>
            <div className="esp-barre">
                <label className="esp-champ esp-champ-ligne">
                    <span>Du</span>
                    <input type="date" value={du} max={au} onChange={(e) => e.target.value && setDu(e.target.value)} />
                </label>
                <label className="esp-champ esp-champ-ligne">
                    <span>au</span>
                    <input type="date" value={au} min={du} max={aujourdhuiLocal().slice(0, 4) + '-12-31'} onChange={(e) => e.target.value && setAu(e.target.value)} />
                </label>
            </div>

            {erreur && <Message erreur>{erreur}</Message>}
            {!data && !erreur && <Chargement />}
            {data && (
                <>
                    <div className="esp-indicateurs">
                        <div className="esp-indicateur">
                            <span>Total encaissé</span>
                            <strong>{euros(data.totalCents)}</strong>
                        </div>
                        <div className="esp-indicateur">
                            <span>Encaissements</span>
                            <strong>{data.nombre}</strong>
                        </div>
                        {data.parMoyen.map((p) => (
                            <div key={p.moyen} className="esp-indicateur esp-indicateur-petit">
                                <span>{p.moyen}</span>
                                <strong>{euros(p.totalCents)}</strong>
                            </div>
                        ))}
                    </div>
                    <div className="esp-actions">
                        <button className="esp-btn esp-btn-principal" disabled={!!export_} onClick={() => exporter('xlsx')}>
                            {export_ === 'xlsx' ? 'Export…' : '⬇ Excel'}
                        </button>
                        <button className="esp-btn esp-btn-secondaire" disabled={!!export_} onClick={() => exporter('pdf')}>
                            {export_ === 'pdf' ? 'Export…' : '⬇ PDF (livre des recettes)'}
                        </button>
                    </div>

                    {data.lignes.length === 0 && <Message>Aucun encaissement sur cette période.</Message>}
                    <div className="esp-tableau">
                        {data.lignes.length > 0 && (
                            <div className="esp-tableau-entete">
                                <span>Date</span>
                                <span>Client · prestation</span>
                                <span>Règlement</span>
                                <span>Montant</span>
                                <span />
                            </div>
                        )}
                        {data.lignes.map((l) => (
                            <div key={l.factureId} className="esp-tableau-ligne">
                                <span>{l.date}</span>
                                <span>
                                    <strong>{l.client}</strong>
                                    <small>
                                        {l.nature}
                                        {l.reference ? ` · ${l.reference}` : ''} · {l.numeroFacture}
                                    </small>
                                </span>
                                <span>{l.moyenLibelle}</span>
                                <strong>{euros(l.montantCents)}</strong>
                                <button
                                    className="esp-btn esp-btn-discret"
                                    onClick={() => telecharger(`/factures/${l.factureId}/pdf`, `${l.numeroFacture}.pdf`, true).catch((e) => window.alert(messageErreur(e)))}
                                >
                                    Facture
                                </button>
                            </div>
                        ))}
                    </div>
                    <p className="esp-note">
                        Recettes = sommes réellement encaissées (au salon, en ligne, abonnements, bons cadeaux à l'achat). Une séance réglée par bon cadeau ou abonnement
                        n'apparaît pas une seconde fois. Les commissions Stripe sont à retrouver dans les relevés Stripe.
                    </p>
                </>
            )}
        </>
    );
}

export default Ventes;
