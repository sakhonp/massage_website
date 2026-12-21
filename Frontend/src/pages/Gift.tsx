import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { api, euros, messageErreur, type Soin } from '../api';
import { CATEGORIE_PASSAGE, type SelectionSoin } from '../catalogue';

const MIN_EUROS = 20;
const MAX_EUROS = 1000;
const CLE_COMMANDE = 'bonCadeauEnCours';
/** Achat en ligne suspendu tant que VITE_BONS_CADEAUX_EN_LIGNE n'est pas à "true" (build Cloudflare). */
const VENTE_EN_LIGNE = import.meta.env.VITE_BONS_CADEAUX_EN_LIGNE === 'true';

interface CommandeEnCours {
    montant: number;
    destinataire: string;
    emailCible: string;
    modeEnvoi: 'destinataire' | 'moi';
}

/** Retour de Stripe : on attend la confirmation du paiement par le serveur (webhook). */
function RetourPaiement({ sessionId, annule }: { sessionId: string; annule: boolean }) {
    const navigate = useNavigate();
    const [statut, setStatut] = useState<'attente' | 'PAYE' | 'ANNULE' | 'delai' | 'erreur'>(annule ? 'ANNULE' : 'attente');
    const [erreur, setErreur] = useState('');
    const commande: CommandeEnCours | null = (() => {
        try {
            return JSON.parse(sessionStorage.getItem(CLE_COMMANDE) ?? 'null');
        } catch {
            return null;
        }
    })();

    useEffect(() => {
        if (annule) return;
        let actif = true;
        let essais = 0;
        const verifier = async () => {
            try {
                const r = await api<{ statut: 'EN_ATTENTE' | 'PAYE' | 'ANNULE' }>(`/bons-cadeaux/statut-paiement?session_id=${encodeURIComponent(sessionId)}`);
                if (!actif) return;
                if (r.statut === 'EN_ATTENTE') {
                    if (++essais >= 20) setStatut('delai');
                    else setTimeout(verifier, 2000);
                    return;
                }
                setStatut(r.statut);
                if (r.statut === 'PAYE') sessionStorage.removeItem(CLE_COMMANDE);
            } catch (e) {
                if (!actif) return;
                setErreur(messageErreur(e));
                setStatut('erreur');
            }
        };
        verifier();
        return () => {
            actif = false;
        };
    }, [sessionId, annule]);

    return (
        <main>
            <header className="banner">
                <h1 className="text-4xl font-bold mb-4" style={{ textAlign: 'center' }}>
                    Votre bon cadeau
                </h1>
            </header>
            <div className="retour-paiement">
                <div className="confirmation-box">
                    {statut === 'attente' && (
                        <>
                            <h3>Confirmation du paiement en cours…</h3>
                            <p>Merci de patienter quelques secondes, ne fermez pas cette page.</p>
                        </>
                    )}
                    {statut === 'PAYE' && (
                        <>
                            <h3>🎉 Paiement confirmé, merci !</h3>
                            <p>
                                {commande?.modeEnvoi === 'moi'
                                    ? `Le bon cadeau${commande ? ` de ${commande.montant} €` : ''} et son code vous ont été envoyés par e-mail${commande ? ` à ${commande.emailCible}` : ''}. Vous pouvez l'imprimer ou le transférer${commande?.destinataire ? ` à ${commande.destinataire}` : ''}.`
                                    : `Le bon cadeau${commande ? ` de ${commande.montant} €` : ''} a été envoyé par e-mail${commande ? ` à ${commande.emailCible}` : ''}, avec son code et votre message.`}
                            </p>
                            <p>Votre facture vous a été envoyée par e-mail.</p>
                        </>
                    )}
                    {statut === 'ANNULE' && (
                        <>
                            <h3>Paiement annulé</h3>
                            <p>Aucun montant n'a été débité. Vous pouvez recommencer quand vous le souhaitez.</p>
                            <button type="button" className="btn-valider-cadeau" onClick={() => navigate('/Gift')}>
                                Revenir au bon cadeau
                            </button>
                        </>
                    )}
                    {statut === 'delai' && (
                        <>
                            <h3>Paiement en cours de traitement</h3>
                            <p>
                                La confirmation prend plus de temps que prévu. Si votre paiement a abouti, vous recevrez le bon cadeau par e-mail
                                d'ici quelques minutes. Sinon, contactez le salon.
                            </p>
                        </>
                    )}
                    {statut === 'erreur' && (
                        <>
                            <h3>Impossible de vérifier le paiement</h3>
                            <p>{erreur}</p>
                        </>
                    )}
                    <button type="button" className="btn-retour-accueil" onClick={() => navigate('/')}>
                        Retour à l'accueil
                    </button>
                </div>
            </div>
        </main>
    );
}

export function BonCadeau() {
    const [params] = useSearchParams();
    const sessionId = params.get('session_id');
    if (sessionId) return <RetourPaiement sessionId={sessionId} annule={params.get('statut') === 'annule'} />;
    return VENTE_EN_LIGNE ? <FormulaireBonCadeau /> : <VenteAuSalon />;
}

/** Affiché pendant la suspension de la vente en ligne. */
function VenteAuSalon() {
    const navigate = useNavigate();
    // Passage de 15 min « Achat bon cadeau » (absent tant que le seed n'a pas été relancé).
    const [passage, setPassage] = useState<Soin | null>(null);
    useEffect(() => {
        let actif = true;
        api<Soin[]>('/soins')
            .then((liste) => actif && setPassage(liste.find((s) => s.categorie === CATEGORIE_PASSAGE) ?? null))
            .catch(() => undefined);
        return () => {
            actif = false;
        };
    }, []);

    const reserverPassage = () => {
        if (!passage) return;
        const selection: SelectionSoin = {
            soinId: passage.id,
            soin: "Passage au salon : achat d'un bon cadeau",
            dureeMinutes: passage.dureeMinutes,
            prixTTCCents: 0,
            passage: true,
        };
        navigate('/commander', { state: selection });
    };

    return (
        <main>
            <header className="banner">
                <h1 className="text-4xl font-bold mb-4" style={{ textAlign: 'center' }}>
                    Offrir un Bon Cadeau
                </h1>
            </header>
            <div className="retour-paiement">
                <div className="confirmation-box">
                    <h2>Bons cadeaux en vente au salon</h2>
                    <p>
                        L'achat en ligne est momentanément suspendu. Nos bons cadeaux, valables 1 an sur tous les soins,
                        sont disponibles directement au salon.
                    </p>
                    <p>
                        <strong>103 Rue de Sèvres, Galerie le Sévrien, 75006 Paris</strong>
                    </p>
                    {passage && (
                        <>
                            <p>
                                Notre masseuse vous reçoit seule : pour être sûr(e) qu'elle soit disponible, réservez un court passage de{' '}
                                {passage.dureeMinutes} minutes. Vous choisirez le montant du bon et le réglerez sur place.
                            </p>
                            <button type="button" className="btn-valider-cadeau" onClick={reserverPassage}>
                                Réserver mon passage ({passage.dureeMinutes} min)
                            </button>
                        </>
                    )}
                    <br/>
                    <p>Vous avez déjà un bon cadeau ? Il reste utilisable lors de votre réservation en ligne.</p>
                    <button type="button" className="btn-retour-accueil" onClick={() => navigate('/')}>
                        Retour à l'accueil
                    </button>
                </div>
            </div>
        </main>
    );
}

function FormulaireBonCadeau() {
    // États du formulaire
    const [montant, setMontant] = useState<number>(90);
    const [montantLibre, setMontantLibre] = useState<string>('');
    const [destinataire, setDestinataire] = useState<string>('');
    const [expediteur, setExpediteur] = useState<string>('');
    const [emailAcheteur, setEmailAcheteur] = useState<string>('');
    const [message, setMessage] = useState<string>('');
    const [modeEnvoi, setModeEnvoi] = useState<'destinataire' | 'moi'>('destinataire');
    const [emailCible, setEmailCible] = useState<string>('');
    const [accepteCGV, setAccepteCGV] = useState<boolean>(false);
    const [erreur, setErreur] = useState('');
    const [envoi, setEnvoi] = useState(false);

    // Calqués sur la carte des huiles & pierres chaudes : 60 € (30 min), 90 € (1H), 120 € (1H30), 160 € (2H)
    const montantsPredefinis = [60, 90, 120, 160];

    const handleSelectMontant = (valeur: number) => {
        setMontant(valeur);
        setMontantLibre('');
    };

    const handleMontantLibreChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        setMontantLibre(val);
        const nombre = parseInt(val, 10);
        setMontant(!isNaN(nombre) && nombre > 0 ? nombre : 0);
    };

    const handleValider = async (e: React.FormEvent) => {
        e.preventDefault();
        setErreur('');
        if (!Number.isInteger(montant) || montant < MIN_EUROS || montant > MAX_EUROS) {
            setErreur(`Le montant doit être un nombre entier d'euros entre ${MIN_EUROS} € et ${MAX_EUROS} €.`);
            return;
        }
        if (!accepteCGV) return;

        const destinataireEmail = modeEnvoi === 'moi' ? emailAcheteur.trim() : emailCible.trim();
        setEnvoi(true);
        try {
            const r = await api<{ checkoutUrl: string }>('/bons-cadeaux', {
                method: 'POST',
                body: {
                    montantCents: montant * 100,
                    acheteurNom: expediteur.trim(),
                    acheteurEmail: emailAcheteur.trim(),
                    destinataireNom: destinataire.trim(),
                    destinataireEmail,
                    message: message.trim() || undefined,
                    acceptCgv: true,
                },
            });
            const commande: CommandeEnCours = { montant, destinataire: destinataire.trim(), emailCible: destinataireEmail, modeEnvoi };
            sessionStorage.setItem(CLE_COMMANDE, JSON.stringify(commande));
            // Paiement sur la page sécurisée de Stripe ; retour automatique ensuite.
            window.location.assign(r.checkoutUrl);
        } catch (err) {
            setErreur(messageErreur(err));
            setEnvoi(false);
        }
    };

    return (
        <main>
            <header className="banner">
                <h1 className="text-4xl font-bold mb-4" style={{ textAlign: 'center' }}>
                    Offrir un Bon Cadeau
                </h1>
            </header>

            <div className="cadeau-wrapper">
                {/* COLONNE GAUCHE : FORMULAIRE DE PERSONNALISATION */}
                <form className="cadeau-form" onSubmit={handleValider}>
                    <h2>1. Choisissez le montant</h2>
                    <div className="montants-grid">
                        {montantsPredefinis.map((prix) => (
                            <button
                                type="button"
                                key={prix}
                                onClick={() => handleSelectMontant(prix)}
                                className={`montant-pill ${montant === prix && montantLibre === '' ? 'actif' : ''}`}
                            >
                                {prix} €
                            </button>
                        ))}
                    </div>

                    <div className="champ-groupe">
                        <label htmlFor="cadeau-montant-libre">
                            Ou entrez un montant libre ({MIN_EUROS} à {MAX_EUROS} €) :
                        </label>
                        <div className="input-euro">
                            <input
                                id="cadeau-montant-libre"
                                type="number"
                                min={MIN_EUROS}
                                max={MAX_EUROS}
                                step={1}
                                placeholder="Ex : 85"
                                value={montantLibre}
                                onChange={handleMontantLibreChange}
                            />
                            <span>€</span>
                        </div>
                    </div>

                    <h2>2. Personnalisez la carte</h2>
                    <div className="champs-duo">
                        <div className="champ-groupe">
                            <label htmlFor="cadeau-dest">Pour (Prénom du destinataire) *</label>
                            <input id="cadeau-dest" type="text" required minLength={2} placeholder="Ex : Camille" value={destinataire} onChange={(e) => setDestinataire(e.target.value)} />
                        </div>
                        <div className="champ-groupe">
                            <label htmlFor="cadeau-exp">De la part de *</label>
                            <input id="cadeau-exp" type="text" required minLength={2} placeholder="Ex : Lucas" value={expediteur} onChange={(e) => setExpediteur(e.target.value)} />
                        </div>
                    </div>

                    <div className="champ-groupe">
                        <label htmlFor="cadeau-msg">Un petit mot (optionnel)</label>
                        <textarea
                            id="cadeau-msg"
                            rows={3}
                            maxLength={140}
                            placeholder="Joyeux anniversaire ! Profite bien de ce moment de détente..."
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                        />
                    </div>

                    <h2>3. Vos coordonnées et l'envoi</h2>
                    <div className="champ-groupe">
                        <label htmlFor="cadeau-acheteur">Votre adresse e-mail (facture) *</label>
                        <input id="cadeau-acheteur" type="email" required placeholder="vous@mail.com" value={emailAcheteur} onChange={(e) => setEmailAcheteur(e.target.value)} />
                    </div>

                    <div className="mode-envoi-options">
                        <button type="button" className={`mode-btn ${modeEnvoi === 'destinataire' ? 'actif' : ''}`} onClick={() => setModeEnvoi('destinataire')}>
                            ✉️ Envoyer par e-mail au destinataire
                        </button>
                        <button type="button" className={`mode-btn ${modeEnvoi === 'moi' ? 'actif' : ''}`} onClick={() => setModeEnvoi('moi')}>
                            💬 Le recevoir moi-même (imprimer / transférer)
                        </button>
                    </div>

                    {modeEnvoi === 'destinataire' && (
                        <div className="champ-groupe">
                            <label htmlFor="cadeau-email">Adresse e-mail du destinataire *</label>
                            <input id="cadeau-email" type="email" required placeholder="exemple@mail.com" value={emailCible} onChange={(e) => setEmailCible(e.target.value)} />
                        </div>
                    )}

                    <div className="legal-notice-encart">
                        <strong>Conditions du bon cadeau :</strong>
                        <ul>
                            <li>
                                <strong>Validité :</strong> 12 mois à compter de la date d'achat sur tous les soins du salon.
                            </li>
                            <li>
                                <strong>Utilisation :</strong> cessible au porteur, utilisable en une ou plusieurs fois selon le solde, non remboursable
                                et non échangeable contre des espèces.
                            </li>
                            <li>
                                <strong>Paiement :</strong> par carte bancaire sur la page sécurisée de notre prestataire Stripe. Le code du bon est
                                envoyé par e-mail dès la confirmation du paiement.
                            </li>
                            <li>
                                <strong>Droit de rétractation :</strong> 14 jours à compter de l'achat en ligne, sauf si le bon est utilisé avant
                                l'expiration de ce délai.
                            </li>
                        </ul>
                    </div>

                    <div className="legal-checkboxes">
                        <label className="checkbox-row">
                            <input type="checkbox" required checked={accepteCGV} onChange={(e) => setAccepteCGV(e.target.checked)} />
                            <span>
                                J'accepte les{' '}
                                <Link to="/cgv" target="_blank">
                                    Conditions Générales de Vente
                                </Link>{' '}
                                et les conditions d'utilisation des bons cadeaux. *
                            </span>
                        </label>
                    </div>

                    {erreur && <p style={{ color: '#d15a06', fontWeight: 700, marginBottom: '12px' }}>{erreur}</p>}

                    <button type="submit" className="btn-valider-cadeau" disabled={envoi}>
                        {envoi ? 'Redirection vers le paiement…' : `Commander avec obligation de paiement — ${montant ? euros(montant * 100) : '0 €'}`}
                    </button>
                </form>

                {/* COLONNE DROITE : APERÇU EN DIRECT DU BON CADEAU */}
                <div className="cadeau-preview-zone">
                    <span className="preview-label">Aperçu en direct de votre carte</span>

                    <div className="carte-cadeau-visuel">
                        <div className="carte-cadeau-bordure">
                            <div className="carte-cadeau-top">
                                <span className="carte-salon-nom">BON CADEAU • BIEN-ÊTRE</span>
                                <span className="carte-montant-badge">{montant || 0} €</span>
                            </div>

                            <div className="carte-cadeau-centre">
                                <p className="carte-ligne-nom">
                                    Pour : <strong>{destinataire || 'Prénom du bénéficiaire'}</strong>
                                </p>
                                <p className="carte-ligne-nom">
                                    De la part de : <strong>{expediteur || 'Votre prénom'}</strong>
                                </p>

                                <p className="carte-message-perso">« {message || 'Un moment de pure détente et de relaxation rien que pour vous.'} »</p>
                            </div>

                            <div className="carte-cadeau-bottom">
                                <span>Code : XXXX-XXXX-XXXX (envoyé après paiement)</span>
                                <span>Valable 1 an sur tous les soins</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </main>
    );
}

export default BonCadeau;
