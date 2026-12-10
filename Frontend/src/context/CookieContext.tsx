import React, { createContext, useContext, useState, useEffect } from 'react';

export interface CookiePreferences {
    essentiels: boolean; // Toujours true (localStorage réservation)
    tiersCartes: boolean; // Google Maps iframe
    mesureAudience: boolean; // Analytics éventuels
}

interface CookieContextType {
    preferences: CookiePreferences;
    hasConsented: boolean;
    isModalOpen: boolean;
    openSettings: () => void;
    closeSettings: () => void;
    acceptAll: () => void;
    rejectAll: () => void;
    saveCustomPreferences: (prefs: Omit<CookiePreferences, 'essentiels'>) => void;
}

const STORAGE_KEY = 'salondefon_cookie_consent_v1';
const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000;

const defaultPrefs: CookiePreferences = {
    essentiels: true,
    tiersCartes: false,
    mesureAudience: false,
};

const CookieContext = createContext<CookieContextType | undefined>(undefined);

export const CookieProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [preferences, setPreferences] = useState<CookiePreferences>(defaultPrefs);
    const [hasConsented, setHasConsented] = useState<boolean>(true); // true par défaut avant hydratation pour éviter le flash
    const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

    useEffect(() => {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) {
            setHasConsented(false);
            return;
        }
        try {
            const parsed = JSON.parse(raw) as { prefs: CookiePreferences; timestamp: number };
            if (Date.now() - parsed.timestamp > SIX_MONTHS_MS) {
                // Expiration CNIL : 6 mois maximum
                localStorage.removeItem(STORAGE_KEY);
                setHasConsented(false);
            } else {
                setPreferences({ ...parsed.prefs, essentiels: true });
                setHasConsented(true);
            }
        } catch {
            setHasConsented(false);
        }
    }, []);

    const persist = (newPrefs: CookiePreferences) => {
        setPreferences(newPrefs);
        setHasConsented(true);
        setIsModalOpen(false);
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({ prefs: newPrefs, timestamp: Date.now() })
        );
    };

    const acceptAll = () =>
        persist({ essentiels: true, tiersCartes: true, mesureAudience: true });

    const rejectAll = () =>
        persist({ essentiels: true, tiersCartes: false, mesureAudience: false });

    const saveCustomPreferences = (prefs: Omit<CookiePreferences, 'essentiels'>) =>
        persist({ essentiels: true, ...prefs });

    return (
        <CookieContext.Provider
            value={{
                preferences,
                hasConsented,
                isModalOpen,
                openSettings: () => setIsModalOpen(true),
                closeSettings: () => setIsModalOpen(false),
                acceptAll,
                rejectAll,
                saveCustomPreferences,
            }}
        >
            {children}
        </CookieContext.Provider>
    );
};

export const useCookies = () => {
    const ctx = useContext(CookieContext);
    if (!ctx) throw new Error('useCookies doit être utilisé dans un CookieProvider');
    return ctx;
};