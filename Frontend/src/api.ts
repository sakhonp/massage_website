/**
 * Client de l'API backend.
 * L'URL se règle avec VITE_API_URL (fichier Frontend/.env), par défaut l'API locale.
 */
export const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? 'http://localhost:3000/api';

export class ApiError extends Error {
    readonly status: number;
    readonly body: Record<string, unknown>;

    constructor(status: number, message: string, body: Record<string, unknown>) {
        super(message);
        this.status = status;
        this.body = body;
    }
    get raison(): string | undefined {
        return typeof this.body.raison === 'string' ? this.body.raison : undefined;
    }
}

export async function api<T>(path: string, options: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown; token?: string } = {}): Promise<T> {
    let res: Response;
    try {
        res = await fetch(`${API_URL}${path}`, {
            method: options.method ?? 'GET',
            headers: {
                ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
                ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
            },
            body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        });
    } catch {
        throw new ApiError(0, 'Le serveur de réservation est injoignable. Réessayez dans un instant.', {});
    }
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
        const m = data.message;
        const message = Array.isArray(m) ? m.join(' • ') : typeof m === 'string' ? m : 'Une erreur est survenue.';
        throw new ApiError(res.status, res.status === 429 ? 'Trop de tentatives : réessayez un peu plus tard, ou contactez le salon.' : message, data);
    }
    return data as T;
}

export function messageErreur(e: unknown): string {
    return e instanceof Error ? e.message : 'Une erreur est survenue.';
}

// ─── Types renvoyés par l'API ───────────────────────────────────────────────

export interface Soin {
    id: number;
    slug: string;
    categorie: string;
    nom: string;
    dureeMinutes: number;
    prixTTCCents: number;
}

export interface Creneau {
    heure: string;
    debut: string;
}

export interface ReservationVue {
    reference: string;
    soin: string;
    dureeMinutes: number;
    date: string;
    heure: string;
    statut: 'EN_ATTENTE' | 'PAYE' | 'ANNULEE';
    modePaiement: 'SUR_PLACE' | 'EN_LIGNE';
    prixTTCCents: number;
    montantBonCents: number;
    minutesAbonnement: number;
    resteAPayerCents: number;
    nom: string;
}

export interface FormuleAbonnement {
    id: number;
    slug: string;
    nom: string;
    minutes: number;
    prixTTCCents: number;
    validiteMois: number;
}

// ─── Formatage ──────────────────────────────────────────────────────────────

export const euros = (cents: number) =>
    (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: cents % 100 ? 2 : 0 });

/** 30 → "30 min", 60 → "1H", 90 → "1H30" (même style que la carte du salon) */
export const duree = (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m} min`;
    return m ? `${h}H${String(m).padStart(2, '0')}` : `${h}H`;
};

/** 90 → "1 h 30", pour les phrases ("1 h 30 décomptée") */
export const heures = (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m} min`;
    return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
};

/** "2026-12-16" → "mercredi 16 décembre 2026" */
export const dateLongue = (iso: string) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** Date du jour au format AAAA-MM-JJ (heure locale, pas UTC). */
export const aujourdhuiLocal = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
