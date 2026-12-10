import { useState } from 'react';
import { messageErreur } from '../api';
import { adminApi, useCharge } from './apiAdmin';
import { Chargement, Message } from './composants';

/**
 * Abonnement de l'agenda du téléphone (Google, iPhone, Outlook) aux rendez-vous :
 * une adresse secrète en lecture seule, mise à jour automatiquement.
 */
export function Agenda() {
    const [version, setVersion] = useState(0);
    const { data, erreur } = useCharge(() => adminApi<{ url: string | null }>('/agenda'), `agenda|${version}`);
    const [action, setAction] = useState('');
    const [copie, setCopie] = useState(false);

    const executer = async (methode: 'POST' | 'DELETE', confirmation?: string) => {
        if (confirmation && !window.confirm(confirmation)) return;
        setAction('');
        try {
            await adminApi('/agenda', { method: methode });
            setVersion((v) => v + 1);
            setCopie(false);
        } catch (e) {
            setAction(messageErreur(e));
        }
    };

    const copier = async (url: string) => {
        try {
            await navigator.clipboard.writeText(url);
            setCopie(true);
        } catch {
            setAction('Copie impossible : sélectionnez l’adresse et copiez-la à la main.');
        }
    };

    if (erreur) return <Message erreur>{erreur}</Message>;
    if (!data) return <Chargement />;

    return (
        <>
            <div className="esp-carte">
                <h2>Rendez-vous dans l'agenda de votre téléphone</h2>
                <p className="esp-detail">
                    Vos rendez-vous et périodes bloquées apparaissent dans votre agenda habituel (Google Agenda, Calendrier de l'iPhone, Outlook), avec le
                    téléphone du client et le montant à encaisser. Les nouvelles réservations, déplacements et annulations s'y reportent automatiquement.
                    L'agenda est en lecture seule : bloquer un créneau se fait toujours ici, dans l'onglet Planning.
                </p>

                {data.url ? (
                    <>
                        <div className="esp-url-agenda">
                            <input readOnly value={data.url} onFocus={(e) => e.target.select()} aria-label="Adresse de l'agenda" />
                            <button className="esp-btn esp-btn-principal" onClick={() => copier(data.url!)}>
                                {copie ? '✓ Copiée' : "Copier l'adresse"}
                            </button>
                        </div>
                        <p className="esp-detail">
                            <strong>Cette adresse est secrète</strong> : elle donne accès aux noms et téléphones de vos clients. Ne la partagez avec personne. En cas de
                            doute (téléphone perdu…), générez-en une nouvelle : l'ancienne cesse immédiatement de fonctionner.
                        </p>
                        <div className="esp-actions">
                            <button
                                className="esp-btn esp-btn-secondaire"
                                onClick={() => executer('POST', "L'ancienne adresse cessera de fonctionner : il faudra réabonner votre agenda. Continuer ?")}
                            >
                                Générer une nouvelle adresse
                            </button>
                            <button className="esp-btn esp-btn-discret" onClick={() => executer('DELETE', 'Désactiver la synchronisation avec votre agenda ?')}>
                                Désactiver
                            </button>
                        </div>
                    </>
                ) : (
                    <div className="esp-actions">
                        <button className="esp-btn esp-btn-principal" onClick={() => executer('POST')}>
                            Activer la synchronisation
                        </button>
                    </div>
                )}
                {action && <Message erreur>{action}</Message>}
            </div>

            {data.url && (
                <div className="esp-carte">
                    <h2>Ajouter l'adresse à votre agenda (une seule fois)</h2>
                    <div className="esp-agenda-guides">
                        <div>
                            <h3>iPhone</h3>
                            <ol>
                                <li>Réglages › Apps › Calendrier › Comptes (ou Réglages › Calendrier › Comptes) › Ajouter un compte › Autre.</li>
                                <li>« Ajouter un calendrier avec abonnement », collez l'adresse, Suivant, Enregistrer.</li>
                                <li>Mise à jour : dans ce même menu Comptes › Nouvelles données › toutes les 15 minutes.</li>
                            </ol>
                        </div>
                        <div>
                            <h3>Google Agenda (Android)</h3>
                            <ol>
                                <li>Sur un ordinateur, ouvrez calendar.google.com.</li>
                                <li>À gauche, « Autres agendas » › + › « À partir de l'URL », collez l'adresse, « Ajouter l'agenda ».</li>
                                <li>Il apparaît ensuite sur le téléphone. Google le met à jour toutes les quelques heures seulement.</li>
                            </ol>
                        </div>
                        <div>
                            <h3>Outlook</h3>
                            <ol>
                                <li>outlook.com › Calendrier › Ajouter un calendrier.</li>
                                <li>« S'abonner à partir du web », collez l'adresse, Importer.</li>
                            </ol>
                        </div>
                    </div>
                    <p className="esp-detail">
                        Le délai de mise à jour dépend de l'application : en cas de doute sur un rendez-vous de dernière minute, l'onglet « Aujourd'hui » et les
                        e-mails de notification font foi.
                    </p>
                </div>
            )}
        </>
    );
}

export default Agenda;
