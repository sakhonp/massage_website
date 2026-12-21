import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, aujourdhuiLocal, dateLongue, duree, euros, heures, messageErreur, type Creneau, type ReservationVue } from '../api';

const STATUTS: Record<ReservationVue['statut'], string> = {
    EN_ATTENTE: 'Confirmé • à régler au salon',
    PAYE: 'Confirmé • réglé',
    ANNULEE: 'Annulé',
};

export function ModifierReservation() {
    const navigate = useNavigate();
    const location = useLocation();
    const aujourdhui = aujourdhuiLocal();
    // Pré-remplissage depuis la page de confirmation de réservation
    const prerempli = location.state as { reference?: string; email?: string } | null;

    // Recherche
    const [emailRecherche, setEmailRecherche] = useState(prerempli?.email ?? '');
    const [refRecherche, setRefRecherche] = useState(prerempli?.reference ?? '');
    const [erreur, setErreur] = useState('');
    const [chargement, setChargement] = useState(false);

    // Dossier ouvert (jeton d'accès valable 30 min, gardé en mémoire uniquement)
    const [token, setToken] = useState('');
    const [reservation, setReservation] = useState<ReservationVue | null>(null);
    const [nouvelleDate, setNouvelleDate] = useState('');
    const [creneaux, setCreneaux] = useState<Creneau[] | null>(null);
    const [nouveauCreneau, setNouveauCreneau] = useState('');
    const [statutAction, setStatutAction] = useState<'modifie' | 'annule' | null>(null);

    // Créneaux libres pour un déplacement (le créneau actuel du client compte comme libre)
    useEffect(() => {
        if (!token || !nouvelleDate) return;
        let actif = true;
        api<{ creneaux: Creneau[] }>(`/reservations/moi/disponibilites?date=${nouvelleDate}`, { token })
            .then((r) => actif && setCreneaux(r.creneaux))
            .catch((e) => {
                if (!actif) return;
                setCreneaux([]);
                setErreur(messageErreur(e));
            });
        return () => {
            actif = false;
        };
    }, [token, nouvelleDate]);

    const handleRechercher = async (e: React.FormEvent) => {
        e.preventDefault();
        setErreur('');
        setStatutAction(null);
        setChargement(true);
        try {
            const r = await api<{ accessToken: string; reservation: ReservationVue }>('/reservations/acces', {
                method: 'POST',
                body: { reference: refRecherche.trim().toUpperCase(), email: emailRecherche.trim() },
            });
            setToken(r.accessToken);
            setReservation(r.reservation);
            setNouvelleDate('');
        } catch (err) {
            setErreur(messageErreur(err));
        } finally {
            setChargement(false);
        }
    };

    const handleEnregistrerModif = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!reservation || !nouveauCreneau) {
            setErreur('Choisissez une nouvelle date et un créneau disponible.');
            return;
        }
        setErreur('');
        setChargement(true);
        try {
            const maj = await api<ReservationVue>('/reservations/moi/deplacer', { method: 'POST', token, body: { date: nouvelleDate, heure: nouveauCreneau } });
            setReservation(maj);
            setStatutAction('modifie');
            setNouvelleDate('');
            setToken(''); // plus de nouvelle modification sans repasser par la recherche
        } catch (err) {
            setErreur(messageErreur(err));
        } finally {
            setChargement(false);
        }
    };

    const handleAnnuler = async () => {
        if (!reservation) return;
        if (!window.confirm(`Annuler définitivement le rendez-vous du ${dateLongue(reservation.date)} à ${reservation.heure} ?`)) return;
        setErreur('');
        setChargement(true);
        try {
            const maj = await api<ReservationVue>('/reservations/moi/annuler', { method: 'POST', token });
            setReservation(maj);
            setStatutAction('annule');
            setToken('');
        } catch (err) {
            setErreur(messageErreur(err));
        } finally {
            setChargement(false);
        }
    };

    const fermerDossier = () => {
        setReservation(null);
        setToken('');
        setStatutAction(null);
        setErreur('');
    };

    const modifiable = reservation && reservation.statut !== 'ANNULEE';

    // Après une modification ou une annulation : uniquement le message de confirmation,
    // sans le formulaire (évite les envois répétés et les emails en double).
    if (statutAction && reservation) {
        return (
            <main>
                <header className="banner">
                    <h1 className="text-4xl font-bold mb-4" style={{ textAlign: 'center' }}>
                        Gérer ma réservation
                    </h1>
                </header>
                <div className="retour-paiement">
                    <div className="confirmation-box">
                        {statutAction === 'modifie' ? (
                            <>
                                <h2>✓ Rendez-vous mis à jour !</h2>
                                <p>
                                    Votre séance <strong>{reservation.soin}</strong> est désormais prévue le{' '}
                                    <strong>{dateLongue(reservation.date)}</strong> à <strong>{reservation.heure}</strong>.
                                </p>
                                <p>Un e-mail de confirmation vous a été envoyé (dossier {reservation.reference}).</p>
                            </>
                        ) : (
                            <>
                                <h2>Rendez-vous annulé</h2>
                                <p>
                                    Votre réservation {reservation.reference} a bien été annulée et un e-mail de confirmation vous a été envoyé.
                                    {reservation.minutesAbonnement > 0 && ' Les heures ont été recréditées sur votre abonnement.'}
                                </p>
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

    return (
        <main>
            <header className="banner">
                <h1 className="text-4xl font-bold mb-4" style={{ textAlign: 'center' }}>
                    Gérer ma réservation
                </h1>
            </header>

            <div className="cadeau-wrapper">
                {/* COLONNE GAUCHE : RECHERCHE OU FORMULAIRE DE MODIFICATION */}
                {!reservation ? (
                    <form className="cadeau-form" onSubmit={handleRechercher}>
                        <h2>Retrouver votre rendez-vous</h2>
                        <p style={{ color: '#5c3415', fontSize: '14.5px', marginBottom: '18px' }}>
                            Saisissez votre numéro de réservation (reçu par e-mail) et l'adresse e-mail utilisée lors de la réservation.
                        </p>

                        <div className="champ-groupe">
                            <label>Numéro de réservation *</label>
                            <input
                                type="text"
                                required
                                pattern="RES-[0-9]{6}"
                                title="Format : RES- suivi de 6 chiffres"
                                placeholder="Ex : RES-482910"
                                value={refRecherche}
                                onChange={(e) => setRefRecherche(e.target.value.toUpperCase())}
                            />
                        </div>

                        <div className="champ-groupe">
                            <label>Adresse e-mail *</label>
                            <input type="email" required placeholder="sophie@mail.com" value={emailRecherche} onChange={(e) => setEmailRecherche(e.target.value)} />
                        </div>

                        {erreur && <p style={{ color: '#d15a06', fontWeight: 700, fontSize: '14px' }}>{erreur}</p>}

                        <button type="submit" className="btn-valider-cadeau" disabled={chargement}>
                            {chargement ? 'Recherche…' : 'Rechercher ma réservation'}
                        </button>
                    </form>
                ) : modifiable ? (
                    <form className="cadeau-form" onSubmit={handleEnregistrerModif}>
                        <h2>Modifier la date ou l'horaire</h2>

                        <div className="champ-groupe">
                            <label>Nouvelle date *</label>
                            <input
                                type="date"
                                required
                                min={aujourdhui}
                                value={nouvelleDate}
                                onChange={(e) => {
                                    setNouvelleDate(e.target.value);
                                    setCreneaux(null);
                                    setNouveauCreneau('');
                                }}
                            />
                        </div>

                        <div className="champ-groupe">
                            <label>Nouveau créneau *</label>
                            {!nouvelleDate && <small className="message-etat-petit">Choisissez une date pour voir les créneaux libres.</small>}
                            {nouvelleDate && creneaux === null && <small className="message-etat-petit">Recherche des créneaux libres…</small>}
                            {nouvelleDate && creneaux?.length === 0 && (
                                <small className="message-etat-petit">Aucun créneau disponible ce jour-là. Essayez une autre date.</small>
                            )}
                            {!!creneaux?.length && (
                                <div className="montants-grid creneaux-grid">
                                    {creneaux.map((c) => (
                                        <button
                                            type="button"
                                            key={c.heure}
                                            onClick={() => setNouveauCreneau(c.heure)}
                                            className={`montant-pill ${nouveauCreneau === c.heure ? 'actif' : ''}`}
                                        >
                                            {c.heure}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {erreur && <p style={{ color: '#d15a06', fontWeight: 700, fontSize: '14px' }}>{erreur}</p>}

                        <button type="submit" className="btn-valider-cadeau" disabled={chargement || !nouveauCreneau}>
                            Enregistrer les modifications
                        </button>

                        <button type="button" onClick={handleAnnuler} disabled={chargement} className="btn-annuler-rdv">
                            Annuler ce rendez-vous
                        </button>
                        <small className="message-etat-petit" style={{ display: 'block', marginTop: '10px' }}>
                            Modification et annulation possibles jusqu'à 24 heures avant le rendez-vous. Au-delà, contactez le salon.
                        </small>
                    </form>
                ) : (
                    <div className="cadeau-form">
                        <h2>Rendez-vous annulé</h2>
                        <p style={{ color: '#5c3415' }}>Ce rendez-vous est annulé : il ne peut plus être modifié.</p>
                        <button type="button" className="btn-valider-cadeau" onClick={() => navigate('/')}>
                            Réserver un nouveau soin
                        </button>
                    </div>
                )}

                {/* COLONNE DROITE : RÉCAPITULATIF & CONFIRMATIONS */}
                <div className="cadeau-preview-zone">
                    <span className="preview-label">Détails du rendez-vous</span>

                    {reservation ? (
                        <div className="confirmation-box" style={{ marginTop: 0, borderColor: '#5c3415' }}>
                            <span className="badge-dossier">Dossier {reservation.reference}</span>

                            <h3 style={{ fontSize: '21px', marginBottom: '10px' }}>{reservation.soin}</h3>
                            <p>
                                <strong>Statut :</strong> {STATUTS[reservation.statut]}
                            </p>
                            <p>
                                <strong>Durée :</strong> {duree(reservation.dureeMinutes)}
                            </p>
                            <p>
                                <strong>Date :</strong> {dateLongue(reservation.date)}
                            </p>
                            <p>
                                <strong>Heure :</strong> {reservation.heure}
                            </p>
                            <p>
                                <strong>Règlement :</strong>{' '}
                                {reservation.minutesAbonnement > 0
                                    ? `abonnement (${heures(reservation.minutesAbonnement)})`
                                    : reservation.statut === 'PAYE'
                                      ? 'réglé'
                                      : reservation.prixTTCCents === 0
                                        ? 'montant du bon cadeau à régler au salon'
                                        : `${euros(reservation.resteAPayerCents)} à régler au salon`}
                            </p>

                            <button type="button" className="btn-retour-accueil" onClick={fermerDossier}>
                                ← Rechercher un autre dossier
                            </button>
                        </div>
                    ) : (
                        <div className="confirmation-box" style={{ marginTop: 0, borderColor: 'rgba(92,52,21,0.2)' }}>
                            <p style={{ margin: 0 }}>Vos informations de réservation s’afficheront ici dès que votre dossier sera retrouvé.</p>
                        </div>
                    )}

                    {statutAction === 'modifie' && reservation && (
                        <div className="confirmation-box">
                            <h3>✓ Rendez-vous mis à jour !</h3>
                            <p>
                                Votre séance <strong>{reservation.soin}</strong> est désormais prévue le <strong>{dateLongue(reservation.date)}</strong> à{' '}
                                <strong>{reservation.heure}</strong>. Un e-mail de confirmation vous a été envoyé.
                            </p>
                            <button type="button" className="btn-retour-accueil" onClick={() => navigate('/')}>
                                Retour à l'accueil
                            </button>
                        </div>
                    )}

                    {statutAction === 'annule' && (
                        <div className="confirmation-box">
                            <h3>Rendez-vous annulé</h3>
                            <p>
                                Votre réservation a bien été annulée et un e-mail de confirmation vous a été envoyé.
                                {reservation && reservation.minutesAbonnement > 0 && ' Les heures ont été recréditées sur votre abonnement.'}
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </main>
    );
}

export default ModifierReservation;
