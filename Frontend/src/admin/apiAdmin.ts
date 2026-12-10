import { useEffect, useRef, useState } from 'react';
import { api, API_URL, ApiError, messageErreur } from '../api';

/**
 * Session de l'espace praticien : le jeton est gardé dans sessionStorage
 * (effacé à la fermeture de l'onglet) et expire côté serveur après 8 h.
 */
const CLE = 'espacePraticien.jeton';

export const session = {
    get: (): string | null => {
        try {
            return sessionStorage.getItem(CLE);
        } catch {
            return null;
        }
    },
    set: (jeton: string) => {
        try {
            sessionStorage.setItem(CLE, jeton);
        } catch {
            /* navigation privée stricte : la session ne survivra pas au rechargement */
        }
    },
    clear: () => {
        try {
            sessionStorage.removeItem(CLE);
        } catch {
            /* rien */
        }
    },
};

/**
 * « Faire confiance à cet appareil » : jeton signé par le serveur (30 jours) qui
 * dispense du code 2FA, jamais du mot de passe. Gardé dans localStorage pour
 * survivre à la fermeture du navigateur ; il ne donne accès à rien à lui seul.
 */
const CLE_APPAREIL = 'espacePraticien.appareil';

export const appareilConfiance = {
    get: (): string | null => {
        try {
            return localStorage.getItem(CLE_APPAREIL);
        } catch {
            return null;
        }
    },
    set: (jeton: string) => {
        try {
            localStorage.setItem(CLE_APPAREIL, jeton);
        } catch {
            /* stockage indisponible : le code sera redemandé */
        }
    },
    clear: () => {
        try {
            localStorage.removeItem(CLE_APPAREIL);
        } catch {
            /* rien */
        }
    },
};

function sessionExpiree() {
    session.clear();
    window.location.assign('/log?expire=1');
}

/** Appel authentifié à /api/admin/… ; une session expirée renvoie vers la connexion. */
export async function adminApi<T>(path: string, options: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown } = {}): Promise<T> {
    try {
        return await api<T>(`/admin${path}`, { ...options, token: session.get() ?? undefined });
    } catch (e) {
        if (e instanceof ApiError && e.status === 401) sessionExpiree();
        throw e;
    }
}

/** Télécharge (ou ouvre) un fichier protégé : PDF de facture, exports. */
export async function telecharger(path: string, nomFichier: string, ouvrir = false): Promise<void> {
    const res = await fetch(`${API_URL}/admin${path}`, { headers: { Authorization: `Bearer ${session.get() ?? ''}` } });
    if (res.status === 401) return sessionExpiree();
    if (!res.ok) throw new Error('Téléchargement impossible');
    const url = URL.createObjectURL(await res.blob());
    if (ouvrir) {
        window.open(url, '_blank', 'noopener');
    } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = nomFichier;
        document.body.appendChild(a);
        a.click();
        a.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Charge des données et les recharge quand `cle` change (ou via `recharger`).
 * Les anciennes données restent affichées pendant le rechargement.
 */
export function useCharge<T>(charger: () => Promise<T>, cle: string) {
    const ref = useRef(charger);
    useEffect(() => {
        ref.current = charger;
    });
    const [data, setData] = useState<T | null>(null);
    const [erreur, setErreur] = useState('');
    const [version, setVersion] = useState(0);

    useEffect(() => {
        let actif = true;
        ref.current()
            .then((d) => {
                if (!actif) return;
                setData(d);
                setErreur('');
            })
            .catch((e) => actif && setErreur(messageErreur(e)));
        return () => {
            actif = false;
        };
    }, [cle, version]);

    return { data, erreur, recharger: () => setVersion((v) => v + 1) };
}

// ─── Formatage ──────────────────────────────────────────────────────────────

const ZONE = 'Europe/Paris';

export const dateHeure = (iso: string | Date) =>
    new Date(iso).toLocaleString('fr-FR', { timeZone: ZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const dateCourte = (iso: string | Date) => new Date(iso).toLocaleDateString('fr-FR', { timeZone: ZONE, day: '2-digit', month: '2-digit', year: 'numeric' });

/** "2026-12-16" → "mer. 16 déc." */
export const jourCourt = (isoJour: string) =>
    new Date(`${isoJour}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

export const ajouterJours = (isoJour: string, n: number) => {
    const d = new Date(`${isoJour}T12:00:00`);
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Lundi de la semaine d'un jour donné. */
export const lundi = (isoJour: string) => {
    const d = new Date(`${isoJour}T12:00:00`);
    const decalage = (d.getDay() + 6) % 7;
    return ajouterJours(isoJour, -decalage);
};

/** "Mozilla/5.0 (iPhone; …) … Safari" → "Safari • iPhone" */
export function navigateurLisible(ua?: string | null): string {
    if (!ua) return 'Inconnu';
    const nav = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /curl|node|axios|python/i.test(ua) ? 'Script' : 'Navigateur';
    const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
    return os ? `${nav} • ${os}` : nav;
}
