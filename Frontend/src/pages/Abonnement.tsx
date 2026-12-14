import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, euros, heures, messageErreur, type FormuleAbonnement } from '../api';

interface Souscription {
    reference: string;
    formule: string;
    minutesTotal: number;
    prixTTCCents: number;
}

interface Solde {
    valide: boolean;
    raison?: string;
    formule?: string;
    statut?: 'EN_ATTENTE' | 'ACTIF' | 'ANNULE';
    minutesRestantes?: number;
    minutesReservees?: number;
    minutesTotal?: number;
    dateExpiration?: string | null;
}

const STATUTS_SOLDE: Record<string, string> = {
    EN_ATTENTE: 'En attente de règlement au salon',
    ACTIF: 'Actif',
    ANNULE: 'Annulé',
};

export function Abonnement() {
    const navigate = useNavigate();
    const [formules, setFormules] = useState<FormuleAbonnement[] | null>(null);
    const [formuleId, setFormuleId] = useState<number | null>(null);
    const [nom, setNom] = useState('');
    const [email, setEmail] = useState('');
    const [telephone, setTelephone] = useState('');
    const [accepteCGV, setAccepteCGV] = useState(false);
    const [accepteNewsletter, setAccepteNewsletter] = useState(false);
    const [erreur, setErreur] = useState('');
    const [envoi, setEnvoi] = useState(false);
    const [souscription, setSouscription] = useState<Souscription | null>(null);

    // Consultation du solde
    const [refSolde, setRefSolde] = useState('');
    const [emailSolde, setEmailSolde] = useState('');
    const [solde, setSolde] = useState<Solde | null>(null);
    const [erreurSolde, setErreurSolde] = useState('');

    useEffect(() => {
        api<FormuleAbonnement[]>('/abonnements/formules')
            .then((f) => {
                setFormules(f);
                if (f.length) setFormuleId(f[f.length - 1].id);
            })
            .catch((e) => setErreur(messageErreur(e)));
    }, []);

    const formule = formules?.find((f) => f.id === formuleId);

    const handleSouscrire = async (e: React.FormEvent) => {
        e.preventDefault();
        setErreur('');
        if (!formule || !accepteCGV) return;
        setEnvoi(true);
        try {
            const r = await api<Souscription>('/abonnements', {
                method: 'POST',
                body: { formuleId: formule.id, nom: nom.trim(), email: email.trim(), telephone: telephone.trim(), newsletterOptIn: accepteNewsletter, acceptCgv: true },
            });
            setSouscription(r);
        } catch (err) {
            setErreur(messageErreur(err));
        } finally {
            setEnvoi(false);
        }
    };

    const handleSolde = async (e: React.FormEvent) => {
        e.preventDefault();
        setErreurSolde('');
        setSolde(null);
        try {
            const r = await api<Solde>('/abonnements/verifier', { method: 'POST', body: { reference: refSolde.trim().toUpperCase(), email: emailSolde.trim() } });
            if (!r.valide && r.raison === 'INVALIDE') setErreurSolde('Aucun abonnement ne correspond à cette référence et cette adresse e-mail.');
            else setSolde(r);
        } catch (err) {
            setErreurSolde(messageErreur(err));
        }
    };

    return (
        <main>
            <header className="banner">
                <h1 className="text-4xl font-bold mb-4" style={{ textAlign: 'center' }}>
                    Abonnement annuel
                </h1>
            </header>

            <section className="abonnement-intro">
                <p>
                    Des heures de massage à utiliser pendant un an, sur <strong>tous les soins de la carte</strong>, au rythme qui vous convient.
                    La durée de chaque soin est déduite de votre abonnement une fois la séance effectuée.
                </p>
            </section>

            <section className="abonnement-formules">
                {formules === null && !erreur && <p className="message-etat">Chargement des formules…</p>}
                {formules?.map((f) => (
                    <button
                        type="button"
                        key={f.id}
                        className={`abonnement-carte ${formuleId === f.id ? 'actif' : ''}`}
                        onClick={() => setFormuleId(f.id)}
                        disabled={!!souscription}
                    >
                        <span className="abonnement-heures">{heures(f.minutes)}</span>
                        <span className="abonnement-prix">{euros(f.prixTTCCents)}</span>
                        <span className="abonnement-detail">Tous les massages au choix</span>
                        <span className="abonnement-detail">Valable {f.validiteMois === 12 ? '1 an' : `${f.validiteMois} mois`} • payable au salon</span>
                    </button>
                ))}
            </section>

            <div className="cadeau-wrapper">
                <form className="cadeau-form" onSubmit={handleSouscrire}>
                    <h2>Souscrire</h2>

                    <div className="champ-groupe">
                        <label htmlFor="abo-nom">Nom et prénom (titulaire) *</label>
                        <input id="abo-nom" type="text" required minLength={2} placeholder="Ex : Sophie Martin" value={nom} onChange={(e) => setNom(e.target.value)} disabled={!!souscription} />
                    </div>
                    <div className="champs-duo">
                        <div className="champ-groupe">
                            <label htmlFor="abo-email">E-mail *</label>
                            <input id="abo-email" type="email" required placeholder="sophie@mail.com" value={email} onChange={(e) => setEmail(e.target.value)} disabled={!!souscription} />
                        </div>
                        <div className="champ-groupe">
                            <label htmlFor="abo-tel">Téléphone *</label>
                            <input id="abo-tel" type="tel" required placeholder="06 12 34 56 78" value={telephone} onChange={(e) => setTelephone(e.target.value)} disabled={!!souscription} />
                        </div>
                    </div>

                    <div className="info-reglement">
                        <span className="info-reglement-icone" aria-hidden="true">🏪</span>
                        <p>
                            <strong>Règlement au salon</strong>
                            <br />
                            Carte bancaire ou espèces, lors de votre prochaine venue. L'abonnement est activé dès le règlement, pour 1 an.
                        </p>
                    </div>

                    <div className="legal-notice-encart">
                        <strong>Conditions de l'abonnement :</strong>
                        <ul>
                            <li>
                                <strong>Nominatif :</strong> utilisable uniquement par son titulaire, avec la référence et l'adresse e-mail de
                                l'abonnement.
                            </li>
                            <li>
                                <strong>Validité :</strong> 1 an à compter du règlement au salon. Les heures non utilisées à l'échéance sont perdues.
                            </li>
                            <li>
                                <strong>Décompte :</strong> à la réservation, la durée du soin est mise de côté sur vos heures ; elle est déduite
                                une fois la séance effectuée. En cas d'annulation plus de 24 h avant le rendez-vous, les heures redeviennent disponibles.
                            </li>
                        </ul>
                    </div>

                    <div className="legal-checkboxes">
                        <label className="checkbox-row">
                            <input type="checkbox" required checked={accepteCGV} onChange={(e) => setAccepteCGV(e.target.checked)} disabled={!!souscription} />
                            <span>
                                J'accepte les{' '}
                                <Link to="/cgv" target="_blank">
                                    Conditions Générales de Vente
                                </Link>{' '}
                                et les conditions de l'abonnement. *
                            </span>
                        </label>
                        <label className="checkbox-row">
                            <input type="checkbox" checked={accepteNewsletter} onChange={(e) => setAccepteNewsletter(e.target.checked)} disabled={!!souscription} />
                            <span>J'accepte de recevoir les offres privilèges et actualités de Sayfon Thaï Massage par e-mail.</span>
                        </label>
                    </div>

                    {erreur && <p style={{ color: '#d15a06', fontWeight: 700, marginBottom: '12px' }}>{erreur}</p>}

                    <button type="submit" className="btn-valider-cadeau" disabled={envoi || !!souscription || !formule}>
                        {souscription
                            ? 'Demande envoyée ✓'
                            : envoi
                              ? 'Envoi…'
                              : formule
                                ? `Souscrire avec obligation de paiement — ${euros(formule.prixTTCCents)} à régler au salon`
                                : 'Choisissez une formule'}
                    </button>
                </form>

                <div className="cadeau-preview-zone">
                    {souscription ? (
                        <div className="confirmation-box" style={{ marginTop: 0 }}>
                            <h3>🎉 Demande d'abonnement enregistrée !</h3>
                            <p>
                                Abonnement <strong>{souscription.formule}</strong> ({heures(souscription.minutesTotal)} de massages) :{' '}
                                <strong>{euros(souscription.prixTTCCents)}</strong> à régler au salon. Il sera activé dès le règlement, pour 1 an.
                            </p>
                            <div className="message-copie-bloc">
                                <p style={{ fontWeight: 700 }}>
                                    Votre référence : <span style={{ color: '#d15a06', fontSize: '16px' }}>{souscription.reference}</span>
                                </p>
                                <p style={{ fontSize: '12.5px' }}>Un e-mail récapitulatif vous a été envoyé. Gardez cette référence : elle sert à réserver avec votre abonnement.</p>
                            </div>
                            <button type="button" className="btn-retour-accueil" onClick={() => navigate('/')}>
                                Retour à l'accueil
                            </button>
                        </div>
                    ) : (
                        <form className="confirmation-box" style={{ marginTop: 0, borderColor: '#5c3415' }} onSubmit={handleSolde}>
                            <h3 style={{ fontSize: '20px' }}>Déjà abonné(e) ? Consultez votre solde</h3>
                            <div className="champ-groupe">
                                <label htmlFor="solde-ref">Référence *</label>
                                <input id="solde-ref" type="text" required placeholder="ABO-7K3M9Q" value={refSolde} onChange={(e) => setRefSolde(e.target.value.toUpperCase())} />
                            </div>
                            <div className="champ-groupe">
                                <label htmlFor="solde-email">E-mail de l'abonnement *</label>
                                <input id="solde-email" type="email" required value={emailSolde} onChange={(e) => setEmailSolde(e.target.value)} />
                            </div>
                            <button type="submit" className="btn-copier">
                                Voir mon solde
                            </button>
                            {erreurSolde && <p style={{ color: '#d15a06', fontWeight: 700 }}>{erreurSolde}</p>}
                            {solde && (
                                <div className="message-copie-bloc">
                                    <p>
                                        <strong>{solde.formule}</strong> • {STATUTS_SOLDE[solde.statut ?? ''] ?? solde.statut}
                                        {solde.raison === 'EXPIRE' && ' (expiré)'}
                                    </p>
                                    <p>
                                        Heures restantes : <strong>{heures(solde.minutesRestantes ?? 0)}</strong> sur {heures(solde.minutesTotal ?? 0)}
                                    </p>
                                    {(solde.minutesReservees ?? 0) > 0 && (
                                        <p>Dont {heures(solde.minutesReservees!)} réservée{solde.minutesReservees! > 60 ? 's' : ''} pour vos prochaines séances</p>
                                    )}
                                    {solde.dateExpiration && <p>Valable jusqu'au {new Date(solde.dateExpiration).toLocaleDateString('fr-FR')}</p>}
                                </div>
                            )}
                        </form>
                    )}
                </div>
            </div>
        </main>
    );
}

export default Abonnement;
