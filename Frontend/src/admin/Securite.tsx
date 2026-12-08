import { useState } from 'react';
import { adminApi, dateHeure, navigateurLisible, useCharge } from './apiAdmin';
import { Chargement, Message, Pagination } from './composants';

interface Moi {
    email: string;
    totpActif: boolean;
}

interface Connexion {
    id: string;
    email: string;
    ip: string;
    userAgent: string | null;
    succes: boolean;
    motif: string;
    createdAt: string;
}

interface Action {
    id: string;
    action: string;
    cible: string | null;
    ip: string | null;
    createdAt: string;
    admin: { email: string } | null;
}

const MOTIFS: Record<string, string> = {
    OK: 'Connexion réussie',
    MOT_DE_PASSE: 'Mauvais mot de passe',
    CODE_2FA: 'Mauvais code de vérification',
    CODE_ACTIVATION_2FA: "Mauvais code (activation)",
    COMPTE_INCONNU: 'Compte inexistant',
    MOT_DE_PASSE_OK_ACTIVATION_2FA: 'Mot de passe correct, activation 2FA',
};

const ACTIONS: Record<string, string> = {
    ENCAISSEMENT_SEANCE: 'Encaissement d’une séance',
    ANNULATION_RDV: 'Annulation d’un rendez-vous',
    BLOCAGE_CREE: 'Période bloquée',
    BLOCAGE_SUPPRIME: 'Blocage supprimé',
    ACTIVATION_ABONNEMENT: 'Abonnement activé (encaissé)',
    ANNULATION_ABONNEMENT: 'Demande d’abonnement annulée',
    EXPORT_VENTES_EXCEL: 'Export Excel des ventes',
    EXPORT_VENTES_PDF: 'Export PDF des ventes',
    ACTIVATION_2FA: 'Double authentification activée',
    REINITIALISATION_2FA_CLI: 'Double authentification réinitialisée (serveur)',
    MOT_DE_PASSE_CHANGE_CLI: 'Mot de passe changé (serveur)',
};

export function Securite() {
    const [onglet, setOnglet] = useState<'connexions' | 'actions'>('connexions');
    const [page, setPage] = useState(1);
    const { data: moi } = useCharge(() => adminApi<Moi>('/moi'), 'moi');
    const { data, erreur } = useCharge(
        () => adminApi<{ total: number; items: Array<Connexion | Action> }>(`/journal/${onglet}?page=${page}`),
        `${onglet}|${page}`,
    );

    return (
        <>
            <div className="esp-carte">
                <div className="esp-rdv-ligne">
                    <strong>{moi?.email ?? '…'}</strong>
                    {moi && (
                        <span className={`esp-badge ${moi.totpActif ? 'esp-badge-vert' : 'esp-badge-orange'}`}>
                            {moi.totpActif ? '✓ Double authentification active' : 'Double authentification inactive'}
                        </span>
                    )}
                </div>
                <p className="esp-detail">
                    Verrouillage automatique après 5 tentatives échouées, e-mail d'alerte en cas de blocage ou de connexion depuis un nouvel appareil ou réseau.
                </p>
            </div>

            <div className="esp-segment esp-segment-large">
                <button
                    className={onglet === 'connexions' ? 'actif' : ''}
                    onClick={() => {
                        setOnglet('connexions');
                        setPage(1);
                    }}
                >
                    Connexions
                </button>
                <button
                    className={onglet === 'actions' ? 'actif' : ''}
                    onClick={() => {
                        setOnglet('actions');
                        setPage(1);
                    }}
                >
                    Actions
                </button>
            </div>

            {erreur && <Message erreur>{erreur}</Message>}
            {!data && !erreur && <Chargement />}
            {data && data.items.length === 0 && <Message>Aucune entrée.</Message>}
            {data &&
                onglet === 'connexions' &&
                (data.items as Connexion[]).map((c) => (
                    <div key={c.id} className={`esp-ligne esp-journal ${c.succes ? '' : 'esp-journal-echec'}`}>
                        <span>
                            <strong>{c.succes ? '✓' : '✗'} {MOTIFS[c.motif] ?? c.motif}</strong>
                            <small>
                                {c.email} · {navigateurLisible(c.userAgent)} · IP {c.ip}
                            </small>
                        </span>
                        <span>{dateHeure(c.createdAt)}</span>
                    </div>
                ))}
            {data &&
                onglet === 'actions' &&
                (data.items as Action[]).map((a) => (
                    <div key={a.id} className="esp-ligne esp-journal">
                        <span>
                            <strong>{ACTIONS[a.action] ?? a.action}</strong>
                            <small>
                                {a.cible ? `${a.cible} · ` : ''}
                                {a.admin?.email ?? 'serveur'}
                                {a.ip ? ` · IP ${a.ip}` : ''}
                            </small>
                        </span>
                        <span>{dateHeure(a.createdAt)}</span>
                    </div>
                ))}
            {data && <Pagination page={page} total={data.total} onPage={setPage} />}
        </>
    );
}

export default Securite;
