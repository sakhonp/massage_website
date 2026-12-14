import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useCookies } from '../context/CookieContext';

export function CookieBanner() {
    const {
        preferences,
        hasConsented,
        isModalOpen,
        closeSettings,
        acceptAll,
        rejectAll,
        saveCustomPreferences,
    } = useCookies();

    const [showCustom, setShowCustom] = useState(false);
    const [tiersCartes, setTiersCartes] = useState(preferences.tiersCartes);
    const [mesureAudience, setMesureAudience] = useState(preferences.mesureAudience);

    useEffect(() => {
        setTiersCartes(preferences.tiersCartes);
        setMesureAudience(preferences.mesureAudience);
        if (isModalOpen) setShowCustom(true);
    }, [preferences, isModalOpen]);

    if (hasConsented && !isModalOpen) return null;

    return (
        <div
            className="cookie-overlay"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cookie-banner-title"
        >
            <div className="cookie-box">
                <h2 id="cookie-banner-title">Respect de votre vie privée</h2>
                <p>
                    Sayfon Thaï Massage utilise des traceurs techniques indispensables au fonctionnement de
                    votre réservation, ainsi que des services tiers (carte interactive Google Maps)
                    soumis à votre accord préalable. Votre choix est conservé pendant 6 mois.{' '}
                    <Link to="/politique-cookies" onClick={closeSettings}>
                        En savoir plus
                    </Link>
                    .
                </p>

                {showCustom && (
                    <div className="cookie-custom-list">
                        <div className="cookie-option">
                            <div>
                                <strong>Traceurs strictement nécessaires (Toujours actifs)</strong>
                                <p>Sauvegarde temporaire de votre réservation et de vos préférences de consentement.</p>
                            </div>
                            <input type="checkbox" checked disabled aria-label="Cookies nécessaires" />
                        </div>

                        <div className="cookie-option">
                            <div>
                                <strong>Carte interactive (Google Maps)</strong>
                                <p>Permet d'afficher le plan d'accès au salon (dépose des cookies tiers Google).</p>
                            </div>
                            <input
                                type="checkbox"
                                checked={tiersCartes}
                                onChange={(e) => setTiersCartes(e.target.checked)}
                                aria-label="Autoriser Google Maps"
                            />
                        </div>

                        <div className="cookie-option">
                            <div>
                                <strong>Mesure d'audience anonyme</strong>
                                <p>Nous aide à améliorer la navigation sur le site.</p>
                            </div>
                            <input
                                type="checkbox"
                                checked={mesureAudience}
                                onChange={(e) => setMesureAudience(e.target.checked)}
                                aria-label="Autoriser la mesure d'audience"
                            />
                        </div>
                    </div>
                )}

                {/* Conformité CNIL : 3 boutons strictement de même taille, couleur et visibilité */}
                <div className="cookie-actions">
                    <button type="button" className="cookie-btn" onClick={rejectAll}>
                        Tout refuser
                    </button>

                    {!showCustom ? (
                        <button
                            type="button"
                            className="cookie-btn"
                            onClick={() => setShowCustom(true)}
                        >
                            Personnaliser
                        </button>
                    ) : (
                        <button
                            type="button"
                            className="cookie-btn"
                            onClick={() => saveCustomPreferences({ tiersCartes, mesureAudience })}
                        >
                            Enregistrer mes choix
                        </button>
                    )}

                    <button type="button" className="cookie-btn" onClick={acceptAll}>
                        Tout accepter
                    </button>
                </div>
            </div>
        </div>
    );
}