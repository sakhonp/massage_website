import { useEffect, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { api, ApiError, aujourdhuiLocal, dateLongue, duree, euros, heures, messageErreur, type Creneau, type ReservationVue } from '../api';
import type { SelectionSoin } from '../catalogue';

type Reduction = 'aucune' | 'bon' | 'abonnement';

const RAISONS_BON: Record<string, string> = {
    INVALIDE: 'Code introuvable. Vérifiez la saisie (format XXXX-XXXX-XXXX).',
    EXPIRE: 'Ce bon cadeau a expiré (validité 1 an dépassée).',
    SOLDE_EPUISE: 'Le solde de ce bon cadeau est épuisé.',
};

const RAISONS_ABONNEMENT: Record<string, string> = {
    INVALIDE: "Abonnement introuvable pour cette adresse e-mail. Utilisez l'e-mail de l'abonnement.",
    NON_ACTIF: "Cet abonnement n'est pas encore actif : il le sera dès son règlement au salon.",
    EXPIRE: 'Cet abonnement a expiré.',
    SOLDE_INSUFFISANT: "Il ne reste pas assez d'heures sur cet abonnement pour ce soin.",
};

export function Commander() {
    const location = useLocation();
    const navigate = useNavigate();
    const aujourdhui = aujourdhuiLocal();

    // Soin choisi sur la page de la catégorie
    const selection = location.state as SelectionSoin | null;

    const [date, setDate] = useState('');
    const [creneaux, setCreneaux] = useState<Creneau[] | null>(null);
    const [chargementCreneaux, setChargementCreneaux] = useState(false);
    const [creneau, setCreneau] = useState('');
    const [nom, setNom] = useState('');
    const [email, setEmail] = useState('');
    const [telephone, setTelephone] = useState('');

    // Bon cadeau / abonnement (exclusifs)
    const [typeReduction, setTypeReduction] = useState<Reduction>('aucune');
    const [codeCadeauInput, setCodeCadeauInput] = useState('');
    const [reductionCadeau, setReductionCadeau] = useState(0); // centimes
    const [codeCadeauValide, setCodeCadeauValide] = useState('');
    const [refAbonnementInput, setRefAbonnementInput] = useState('');
    const [abonnementValide, setAbonnementValide] = useState('');
    const [messageReduction, setMessageReduction] = useState('');

    // Consentements légaux (strictement non précochés)
    const [accepteCGV, setAccepteCGV] = useState(false);
    const [confirmeMajeur, setConfirmeMajeur] = useState(false);
    const [accepteNewsletter, setAccepteNewsletter] = useState(false);
    const [erreurFormulaire, setErreurFormulaire] = useState('');
    const [envoi, setEnvoi] = useState(false);

    // Réservation confirmée par le serveur
    const [reservation, setReservation] = useState<ReservationVue | null>(null);
    const [copieOk, setCopieOk] = useState(false);

    const soinId = selection?.soinId;

    // Créneaux réellement libres pour la date choisie
    useEffect(() => {
        if (!date || !soinId) return;
        let actif = true;
        api<{ creneaux: Creneau[] }>(`/disponibilites?date=${date}&soinId=${soinId}`)
            .then((r) => actif && setCreneaux(r.creneaux))
            .catch((e) => {
                if (!actif) return;
                setCreneaux([]);
                setErreurFormulaire(messageErreur(e));
            })
            .finally(() => actif && setChargementCreneaux(false));
        return () => {
            actif = false;
        };
    }, [date, soinId]);

    if (!selection) {
        return (
            <main style={{ textAlign: 'center', padding: '100px 20px', color: '#5c3415' }}>
                <h2>Aucun massage sélectionné</h2>
                <p>Veuillez d'abord choisir un soin et une durée.</p>
                <button className="btn-valider-cadeau" style={{ maxWidth: '260px', marginTop: '15px' }} onClick={() => navigate('/')}>
                    Voir la carte des soins
                </button>
            </main>
        );
    }

    const parAbonnement = typeReduction === 'abonnement' && !!abonnementValide;
    const passage = !!selection.passage;
    const totalAPayer = parAbonnement ? 0 : Math.max(0, selection.prixTTCCents - reductionCadeau);
    const reserve = reservation !== null;

    const changerReduction = (t: Reduction) => {
        setTypeReduction(t);
        setReductionCadeau(0);
        setCodeCadeauValide('');
        setAbonnementValide('');
        setMessageReduction('');
    };

    const verifierBonCadeau = async () => {
        const code = codeCadeauInput.trim();
        if (!code) return;
        setMessageReduction('');
        try {
            const r = await api<{ valide: boolean; raison?: string; montantUtilisableCents?: number; soldeDisponibleCents?: number }>(
                '/bons-cadeaux/verifier',
                { method: 'POST', body: { code, soinId: selection.soinId } },
            );
            if (!r.valide) {
                setReductionCadeau(0);
                setCodeCadeauValide('');
                setMessageReduction(RAISONS_BON[r.raison ?? ''] ?? 'Bon cadeau non utilisable.');
                return;
            }
            setReductionCadeau(r.montantUtilisableCents!);
            setCodeCadeauValide(code.toUpperCase());
            setMessageReduction(
                `Bon validé : -${euros(r.montantUtilisableCents!)} (solde restant après séance : ${euros(r.soldeDisponibleCents! - r.montantUtilisableCents!)}).`,
            );
        } catch (e) {
            setMessageReduction(messageErreur(e));
        }
    };

    const verifierAbonnement = async () => {
        const reference = refAbonnementInput.trim().toUpperCase();
        if (!reference) return;
        if (!email.trim()) {
            setMessageReduction("Renseignez d'abord votre e-mail (section 2) : celui de votre abonnement.");
            return;
        }
        setMessageReduction('');
        try {
            const r = await api<{ valide: boolean; raison?: string; minutesRestantes?: number; minutesDisponibles?: number; dateExpiration?: string | null }>(
                '/abonnements/verifier',
                { method: 'POST', body: { reference, email: email.trim(), soinId: selection.soinId } },
            );
            if (!r.valide) {
                setAbonnementValide('');
                const detail = r.raison === 'SOLDE_INSUFFISANT' && r.minutesRestantes !== undefined ? ` (reste ${heures(r.minutesRestantes)})` : '';
                setMessageReduction((RAISONS_ABONNEMENT[r.raison ?? ''] ?? 'Abonnement non utilisable.') + detail);
                return;
            }
            setAbonnementValide(reference);
            setMessageReduction(
                `Abonnement validé : ${heures(selection.dureeMinutes)} réservées sur vos heures, déduites après la séance (disponible : ${heures(r.minutesDisponibles ?? r.minutesRestantes ?? 0)}).`,
            );
        } catch (e) {
            setMessageReduction(messageErreur(e));
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErreurFormulaire('');

        if (!accepteCGV || !confirmeMajeur) {
            setErreurFormulaire('Veuillez accepter les Conditions Générales de Vente et confirmer les conditions d’âge.');
            return;
        }
        if (!creneau) {
            setErreurFormulaire('Veuillez choisir un créneau disponible.');
            return;
        }
        if (typeReduction === 'bon' && codeCadeauInput.trim() && !codeCadeauValide) {
            setErreurFormulaire('Cliquez sur « Appliquer » pour valider votre bon cadeau, ou videz le champ.');
            return;
        }
        if (typeReduction === 'abonnement' && !abonnementValide) {
            setErreurFormulaire('Cliquez sur « Appliquer » pour valider votre abonnement.');
            return;
        }

        setEnvoi(true);
        try {
            const r = await api<{ reservation: ReservationVue }>('/reservations', {
                method: 'POST',
                body: {
                    soinId: selection.soinId,
                    date,
                    heure: creneau,
                    nom: nom.trim(),
                    email: email.trim(),
                    telephone: telephone.trim(),
                    newsletterOptIn: accepteNewsletter,
                    acceptCgv: true,
                    ...(typeReduction === 'bon' && codeCadeauValide ? { codeCadeau: codeCadeauValide } : {}),
                    ...(parAbonnement ? { referenceAbonnement: abonnementValide } : {}),
                },
            });
            setReservation(r.reservation);
        } catch (err) {
            if (err instanceof ApiError && err.status === 409) {
                // Créneau pris entre-temps : on recharge les disponibilités.
                setErreurFormulaire('Ce créneau vient d’être réservé par quelqu’un d’autre. Choisissez-en un autre.');
                setCreneau('');
                const r = await api<{ creneaux: Creneau[] }>(`/disponibilites?date=${date}&soinId=${selection.soinId}`).catch(() => null);
                if (r) setCreneaux(r.creneaux);
            } else if (err instanceof ApiError && err.raison) {
                setErreurFormulaire(RAISONS_ABONNEMENT[err.raison] ?? RAISONS_BON[err.raison] ?? err.message);
            } else {
                setErreurFormulaire(messageErreur(err));
            }
        } finally {
            setEnvoi(false);
        }
    };

    const copierReference = () => {
        if (!reservation) return;
        navigator.clipboard.writeText(reservation.reference);
        setCopieOk(true);
        setTimeout(() => setCopieOk(false), 2500);
    };

    const libelleBouton = () => {
        if (reserve) return 'Réservation confirmée ✓';
        if (envoi) return 'Réservation en cours…';
        if (passage) return 'Réserver mon passage au salon (15 min)';
        if (parAbonnement) return `Réserver avec mon abonnement — ${heures(selection.dureeMinutes)}`;
        return `Réserver avec obligation de paiement — ${euros(totalAPayer)} à régler au salon`;
    };

    return (
        <main>
            <header className="banner">
                <h1 className="text-4xl font-bold mb-4" style={{ textAlign: 'center' }}>
                    Finaliser votre réservation
                </h1>
            </header>

            <div className="cadeau-wrapper">
                {/* COLONNE GAUCHE : FORMULAIRE DE RENDEZ-VOUS */}
                <form className="cadeau-form" onSubmit={handleSubmit}>
                    <h2>1. Date et horaire souhaités</h2>
                    <div className="champ-groupe">
                        <label htmlFor="res-date">Choisissez une date *</label>
                        <input
                            id="res-date"
                            type="date"
                            required
                            min={aujourdhui}
                            value={date}
                            disabled={reserve}
                            onChange={(e) => {
                                setDate(e.target.value);
                                setCreneau('');
                                setChargementCreneaux(true);
                            }}
                        />
                    </div>

                    <div className="champ-groupe">
                        <label>Choisissez un créneau *</label>
                        {!date && <small className="message-etat-petit">Choisissez d'abord une date pour voir les créneaux libres.</small>}
                        {date && chargementCreneaux && <small className="message-etat-petit">Recherche des créneaux libres…</small>}
                        {date && !chargementCreneaux && creneaux?.length === 0 && (
                            <small className="message-etat-petit">Aucun créneau disponible ce jour-là (salon fermé ou complet). Essayez une autre date.</small>
                        )}
                        {date && !chargementCreneaux && !!creneaux?.length && (
                            <div className="montants-grid creneaux-grid">
                                {creneaux.map((c) => (
                                    <button
                                        type="button"
                                        key={c.heure}
                                        disabled={reserve}
                                        onClick={() => setCreneau(c.heure)}
                                        className={`montant-pill ${creneau === c.heure ? 'actif' : ''}`}
                                    >
                                        {c.heure}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <h2>2. Vos coordonnées</h2>
                    <div className="champ-groupe">
                        <label htmlFor="res-nom">Nom et prénom *</label>
                        <input id="res-nom" type="text" required minLength={2} placeholder="Ex : Sophie Martin" value={nom} onChange={(e) => setNom(e.target.value)} />
                    </div>

                    <div className="champs-duo">
                        <div className="champ-groupe">
                            <label htmlFor="res-email">E-mail (confirmation & référence) *</label>
                            <input
                                id="res-email"
                                type="email"
                                required
                                placeholder="sophie@mail.com"
                                value={email}
                                onChange={(e) => {
                                    setEmail(e.target.value);
                                    if (abonnementValide) changerReduction('abonnement'); // l'abonnement est lié à l'e-mail
                                }}
                            />
                        </div>
                        <div className="champ-groupe">
                            <label htmlFor="res-tel">Téléphone *</label>
                            <input id="res-tel" type="tel" required placeholder="06 12 34 56 78" value={telephone} onChange={(e) => setTelephone(e.target.value)} />
                        </div>
                    </div>

                    {!passage && (
                        <>
                    <h2>3. Bon cadeau ou abonnement (optionnel)</h2>
                    <div className="mode-envoi-options">
                        <button type="button" className={`mode-btn ${typeReduction === 'aucune' ? 'actif' : ''}`} onClick={() => changerReduction('aucune')}>
                            Aucun
                        </button>
                        <button type="button" className={`mode-btn ${typeReduction === 'bon' ? 'actif' : ''}`} onClick={() => changerReduction('bon')}>
                            🎁 Bon cadeau
                        </button>
                        <button type="button" className={`mode-btn ${typeReduction === 'abonnement' ? 'actif' : ''}`} onClick={() => changerReduction('abonnement')}>
                            🎫 Abonnement
                        </button>
                    </div>

                    {typeReduction === 'bon' && (
                        <div className="champ-groupe">
                            <label htmlFor="res-cadeau">Code du bon cadeau</label>
                            <div style={{ display: 'flex', gap: '10px' }}>
                                <input
                                    id="res-cadeau"
                                    type="text"
                                    placeholder="Ex : K7MQ-3XPA-9TRB"
                                    value={codeCadeauInput}
                                    onChange={(e) => {
                                        setCodeCadeauInput(e.target.value.toUpperCase());
                                        setCodeCadeauValide('');
                                        setReductionCadeau(0);
                                    }}
                                    style={{ flex: 1 }}
                                />
                                <button type="button" onClick={verifierBonCadeau} className="montant-pill" style={{ flex: 'none', padding: '0 18px' }}>
                                    Appliquer
                                </button>
                            </div>
                        </div>
                    )}

                    {typeReduction === 'abonnement' && (
                        <div className="champ-groupe">
                            <label htmlFor="res-abonnement">Référence de l'abonnement (avec l'e-mail de l'abonnement)</label>
                            <div style={{ display: 'flex', gap: '10px' }}>
                                <input
                                    id="res-abonnement"
                                    type="text"
                                    placeholder="Ex : ABO-7K3M9Q"
                                    value={refAbonnementInput}
                                    onChange={(e) => {
                                        setRefAbonnementInput(e.target.value.toUpperCase());
                                        setAbonnementValide('');
                                    }}
                                    style={{ flex: 1 }}
                                />
                                <button type="button" onClick={verifierAbonnement} className="montant-pill" style={{ flex: 'none', padding: '0 18px' }}>
                                    Appliquer
                                </button>
                            </div>
                        </div>
                    )}

                    {messageReduction && <small style={{ color: '#d15a06', fontWeight: 700, display: 'block', marginBottom: '12px' }}>{messageReduction}</small>}
                        </>
                    )}

                    <h2>{passage ? '3' : '4'}. Règlement</h2>
                    <div className="info-reglement">
                        <span className="info-reglement-icone" aria-hidden="true">{parAbonnement ? '🎫' : '🏪'}</span>
                        <p>
                            {passage ? (
                                <>
                                    <strong>Bon cadeau réglé au salon, lors de votre passage</strong>
                                    <br />
                                    Choisissez le montant sur place ; carte bancaire ou espèces. Rien à payer en ligne.
                                </>
                            ) : parAbonnement ? (
                                <>
                                    <strong>Séance réglée par votre abonnement</strong>
                                    <br />
                                    La durée du soin est réservée sur vos heures, puis déduite une fois la séance effectuée. Rien à payer.
                                </>
                            ) : (
                                <>
                                    <strong>Paiement au salon, le jour de votre soin</strong>
                                    <br />
                                    Carte bancaire ou espèces. Aucun paiement n'est demandé en ligne.
                                </>
                            )}
                        </p>
                    </div>

                    <div className="legal-notice-encart">
                        <strong>Conditions d'annulation, retard et rétractation :</strong>
                        <ul>
                            <li>
                                <strong>Annulation ou report gratuit :</strong> jusqu'à 24 heures avant le rendez-vous via la page « Gérer ma
                                réservation » (référence + e-mail).
                            </li>
                            <li>
                                <strong>Annulation tardive (&lt; 24h) ou non-présentation (no-show) :</strong> la modification en ligne n'est plus
                                possible ; merci de prévenir le salon au plus vite. En cas d'absences répétées, le salon pourra refuser de nouvelles
                                réservations.
                            </li>
                            <li>
                                <strong>Exception au droit de rétractation :</strong> conformément à l'article L.221-28 12° du Code de la
                                consommation, les prestations de bien-être réservées à une date déterminée ne bénéficient pas du droit de rétractation
                                de 14 jours.
                            </li>
                        </ul>
                    </div>

                    <div className="legal-checkboxes">
                        <label className="checkbox-row">
                            <input type="checkbox" required checked={accepteCGV} onChange={(e) => setAccepteCGV(e.target.checked)} />
                            <span>
                                J'ai lu et j'accepte sans réserve les{' '}
                                <Link to="/cgv" target="_blank">
                                    Conditions Générales de Vente (CGV)
                                </Link>{' '}
                                et je reconnais avoir pris connaissance des conditions d'annulation et du caractère non thérapeutique des soins. *
                            </span>
                        </label>

                        <label className="checkbox-row">
                            <input type="checkbox" required checked={confirmeMajeur} onChange={(e) => setConfirmeMajeur(e.target.checked)} />
                            <span>
                                Je certifie être majeur(e) (ou disposer d'une autorisation parentale écrite et d'un accompagnant majeur le jour du soin
                                pour les mineurs de 16 à 18 ans). *
                            </span>
                        </label>

                        <label className="checkbox-row">
                            <input type="checkbox" checked={accepteNewsletter} onChange={(e) => setAccepteNewsletter(e.target.checked)} />
                            <span>
                                J'accepte de recevoir les offres privilèges et actualités de Sayfon Thaï Massage par e-mail (désinscription possible à tout
                                moment en un clic).
                            </span>
                        </label>
                    </div>

                    {erreurFormulaire && <p style={{ color: '#d15a06', fontWeight: 700, marginBottom: '12px' }}>{erreurFormulaire}</p>}

                    <button type="submit" className="btn-valider-cadeau" disabled={reserve || envoi}>
                        {libelleBouton()}
                    </button>
                </form>

                {/* COLONNE DROITE : RÉCAPITULATIF & NUMÉRO DE DOSSIER */}
                <div className="cadeau-preview-zone">
                    <span className="preview-label">Récapitulatif de votre sélection</span>

                    <div className="confirmation-box" style={{ marginTop: 0, borderColor: '#5c3415' }}>
                        <h3 style={{ fontSize: '22px', marginBottom: '12px' }}>{selection.soin}</h3>
                        <p>
                            <strong>Durée :</strong> {duree(selection.dureeMinutes)}
                        </p>
                        <p>
                            <strong>Date :</strong> {date ? dateLongue(date) : 'À sélectionner'}
                        </p>
                        <p>
                            <strong>Heure :</strong> {creneau || 'À sélectionner'}
                        </p>
                        <p>
                            <strong>Règlement :</strong>{' '}
                            {passage ? 'Montant du bon cadeau, au salon (CB / espèces)' : parAbonnement ? `Abonnement ${abonnementValide}` : 'Au salon, le jour du soin (CB / espèces)'}
                        </p>
                        {!passage && (
                            <p>
                                <strong>Prix prestation :</strong> {euros(selection.prixTTCCents)}
                            </p>
                        )}
                        {reductionCadeau > 0 && (
                            <p style={{ color: '#d15a06' }}>
                                <strong>Bon cadeau ({codeCadeauValide}) :</strong> -{euros(reductionCadeau)}
                            </p>
                        )}
                        {parAbonnement && (
                            <p style={{ color: '#d15a06' }}>
                                <strong>Abonnement :</strong> {heures(selection.dureeMinutes)}, déduite{selection.dureeMinutes > 60 ? 's' : ''} après la séance
                            </p>
                        )}
                        {!passage && (
                            <>
                                <hr style={{ margin: '15px 0', borderColor: 'rgba(92,52,21,0.15)' }} />
                                <p style={{ fontSize: '20px', fontWeight: 800, marginBottom: '4px' }}>Total à régler au salon : {euros(totalAPayer)}</p>
                                <p style={{ fontSize: '12.5px', opacity: 0.8 }}>Prix TTC, TVA 20 % incluse</p>
                            </>
                        )}

                        {!reserve && (
                            <button type="button" className="btn-retour-accueil" onClick={() => navigate(-1)}>
                                ← Changer de soin ou de durée
                            </button>
                        )}
                    </div>

                    {reservation && (
                        <div className="confirmation-box">
                            <h3>🎉 Réservation confirmée !</h3>
                            <p>
                                Merci <strong>{reservation.nom}</strong>, votre {passage ? 'passage' : 'séance'}{' '}
                                <strong>
                                    {selection.soin} ({duree(reservation.dureeMinutes)})
                                </strong>{' '}
                                est enregistrée pour le <strong>{dateLongue(reservation.date)}</strong> à <strong>{reservation.heure}</strong>. Un
                                e-mail de confirmation vous a été envoyé.
                            </p>

                            <div className="message-copie-bloc">
                                <p style={{ fontWeight: 700 }}>
                                    Votre numéro de réservation : <span style={{ color: '#d15a06', fontSize: '16px' }}>{reservation.reference}</span>
                                </p>
                                <p style={{ fontSize: '12.5px', opacity: 0.9 }}>
                                    Conservez ce numéro : avec votre e-mail, il permet de déplacer ou d'annuler votre rendez-vous. Sayfon Thaï Massage (103 Rue
                                    de Sèvres, 75006 Paris) •{' '}
                                    {passage
                                    ? 'montant du bon cadeau à régler au salon'
                                    : reservation.minutesAbonnement > 0
                                      ? 'réglé par abonnement'
                                      : `${euros(reservation.resteAPayerCents)} à régler au salon`}
                                .
                                </p>
                                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                    <button type="button" onClick={copierReference} className="btn-copier">
                                        {copieOk ? '✓ Numéro copié !' : '📋 Copier mon numéro'}
                                    </button>
                                    <button type="button" onClick={() => window.print()} className="btn-copier" style={{ backgroundColor: '#5c3415' }}>
                                        🖨️ Imprimer le récapitulatif
                                    </button>
                                </div>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px' }}>
                                <button type="button" className="btn-retour-accueil" onClick={() => navigate('/')}>
                                    Retour à l'accueil
                                </button>
                                <button
                                    type="button"
                                    className="btn-retour-accueil"
                                    style={{ color: '#d15a06' }}
                                    onClick={() => navigate('/modifier-reservation', { state: { reference: reservation.reference, email: email.trim() } })}
                                >
                                    Gérer ce rendez-vous →
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </main>
    );
}

export default Commander;
