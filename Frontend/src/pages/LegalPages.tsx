import { useCookies } from '../context/CookieContext';

export function MentionsLegalesPage() {
    return (
        <main>
            <header className="banner">
                <h1 className="text-4xl font-bold mb-4" style={{ textAlign: 'center' }}>
                    Mentions Légales
                </h1>
            </header>

            <div className="legal-page-container">
                <p>
                    Conformément aux dispositions de l'article 6 III-1 de la loi n° 2004-575 du 21 juin
                    2004 pour la confiance dans l'économie numérique (LCEN), il est porté à la
                    connaissance des utilisateurs et visiteurs du site <strong>Sayfon Thaï Massage</strong> les
                    présentes mentions légales.
                </p>

                <h2>1. Éditeur du site</h2>
                <ul>
                    <li><strong>Nom commercial :</strong> Sayfon Thaï Massage</li>
                    <li><strong>Raison sociale / Dénomination :</strong> [À COMPLÉTER : Nom de la société ou Nom/Prénom si EI]</li>
                    <li><strong>Forme juridique :</strong> [À COMPLÉTER : SAS / SARL / EURL / Entreprise Individuelle (Micro-entreprise)]</li>
                    <li><strong>Capital social :</strong> [À COMPLÉTER : Montant en € ou « Sans objet » si EI]</li>
                    <li><strong>Adresse du siège social et de l'établissement :</strong> 103 Rue de Sèvres, Galerie le Sévrien, 75006 Paris, France</li>
                    <li><strong>Numéro SIRET :</strong> [À COMPLÉTER : 14 chiffres]</li>
                    <li><strong>Inscription RCS / RNE :</strong> [À COMPLÉTER : RCS Paris B XXX XXX XXX]</li>
                    <li><strong>Numéro de TVA intracommunautaire :</strong> [À COMPLÉTER : FR XX XXXXXXXXX]</li>
                    <li><strong>Téléphone :</strong> [À COMPLÉTER : 01 XX XX XX XX]</li>
                    <li><strong>Adresse e-mail :</strong> cabinetfon@gmail.com</li>
                    <li><strong>Directeur de la publication :</strong> [À COMPLÉTER : Nom, Prénom et qualité du représentant légal]</li>
                </ul>

                <h2>2. Hébergement du site</h2>
                <ul>
                    <li><strong>Site (pages web) :</strong> Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis — vercel.com</li>
                    <li>
                        <strong>Serveur de réservation et base de données :</strong> Railway Corporation, 548 Market St Suite 68956, San Francisco, CA 94104,
                        États-Unis — team@railway.com — serveurs situés dans l'Union européenne
                    </li>
                </ul>

                <h2>3. Assurance Responsabilité Civile Professionnelle (RC Pro)</h2>
                <p>
                    L'exploitant est couvert au titre de son activité de soins de bien-être par un contrat
                    d'assurance Responsabilité Civile Professionnelle souscrit auprès de :{' '}
                    <strong>[À COMPLÉTER : Nom de la compagnie d'assurance, adresse et numéro de police]</strong>,
                    valable sur le territoire français.
                </p>

                <h2>4. Cadre légal de l'activité (Massage bien-être)</h2>
                <p>
                    Conformément à l'article L.4321-1 du Code de la santé publique, les massages proposés
                    par <strong>Sayfon Thaï Massage</strong> sont exclusivement des soins esthétiques, de
                    relaxation et de bien-être à but <strong>non thérapeutique</strong> et{' '}
                    <strong>non médical</strong>. Ils ne s'apparentent en aucun cas à une pratique médicale
                    ou de masso-kinésithérapie.
                </p>

                <h2>5. Propriété intellectuelle</h2>
                <p>
                    L'ensemble des éléments figurant sur le site (textes, visuels, logos, charte graphique,
                    structure) est protégé par les dispositions du Code de la propriété intellectuelle.
                    Toute reproduction ou représentation totale ou partielle sans autorisation écrite
                    préalable de Sayfon Thaï Massage est interdite.
                </p>
            </div>
        </main>
    );
}

export function CGVPage() {
    return (
        <main>
            <header className="banner">
                <h1 className="text-4xl font-bold mb-4" style={{ textAlign: 'center' }}>
                    Conditions Générales de Vente et d'Utilisation (CGV / CGU)
                </h1>
            </header>

            <div className="legal-page-container">
                <p><em>Dernière mise à jour : [À COMPLÉTER : Date de mise en ligne]</em></p>

                <h2>Article 1 — Objet et champ d'application</h2>
                <p>
                    Les présentes Conditions Générales de Vente et d'Utilisation (ci-après « CGV »)
                    régissent l'ensemble des réservations de séances de massage bien-être et des ventes de
                    bons cadeaux réalisées sur le site internet de <strong>Sayfon Thaï Massage</strong> (103 Rue
                    de Sèvres, Galerie le Sévrien, 75006 Paris) auprès de clients consommateurs particuliers.
                </p>

                <h2>Article 2 — Nature des prestations et conditions d'accès</h2>
                <p>
                    Les prestations proposées sont des soins de bien-être et de relaxation traditionnels
                    thaïlandais à but <strong>non thérapeutique et non médical</strong>.
                </p>
                <p>
                    <strong>Contre-indications :</strong> Le client s'engage à signaler avant le début de
                    la séance toute grossesse, allergie cutanée, intervention chirurgicale récente,
                    pathologie cardiaque, circulatoire ou cutanée. Sayfon Thaï Massage se réserve le droit de
                    refuser ou d'adapter un soin en cas de contre-indication manifeste.
                </p>
                <p>
                    <strong>Mineurs :</strong> Les prestations sont réservées aux personnes majeures. Les
                    mineurs âgés de 16 à 18 ans peuvent toutefois accéder aux soins sur présentation d'une
                    autorisation parentale écrite et accompagnés d'un représentant légal majeur présent
                    dans l'établissement.
                </p>

                <h2>Article 3 — Tarifs</h2>
                <p>
                    Les prix des prestations, des abonnements et des bons cadeaux sont indiqués en euros
                    (€), <strong>toutes taxes comprises (TVA 20 % incluse)</strong>. Sayfon Thaï Massage se réserve le droit de modifier ses tarifs à tout moment, les
                    prestations étant facturées sur la base du tarif en vigueur lors de la validation de la
                    commande. En cas d'offre promotionnelle, le prix antérieur le plus bas pratiqué au
                    cours des 30 derniers jours est affiché conformément à l'article L.112-1 bis du Code
                    de la consommation.
                </p>

                <h2>Article 4 — Réservation et modalités de paiement</h2>
                <p>
                    La réservation s'effectue en ligne par le choix du soin, de la durée, de la date et du
                    créneau horaire. La commande devient ferme après vérification du récapitulatif,
                    acceptation des présentes CGV et clic sur le bouton{' '}
                    <em>« Réserver avec obligation de paiement »</em>. Un numéro de référence unique
                    (format <code>RES-XXXXXX</code>) et un e-mail de confirmation sont transmis au client.
                </p>
                <p>
                    <strong>Paiement :</strong> Aucun paiement n'est demandé lors de la réservation en
                    ligne. Le règlement s'effectue au salon le jour de la prestation, par carte bancaire
                    ou en espèces. Le paiement au salon n'exonère pas le client des conditions
                    d'annulation prévues à l'article 5. Une séance peut aussi être réglée par un bon cadeau
                    (article 6) ou déduite d'un abonnement après la séance (article 8).
                </p>
                <p>
                    <strong>Bons cadeaux :</strong> les bons cadeaux se règlent en ligne par carte bancaire,
                    sur la page de paiement sécurisée de notre prestataire Stripe (authentification forte 3D
                    Secure). Aucune donnée bancaire n'est conservée par Sayfon Thaï Massage.
                </p>
                <p>
                    Une facture est remise ou envoyée pour chaque paiement. Elle détaille le montant hors
                    taxes, la TVA au taux de 20 % et le montant TTC.
                </p>

                <h2>Article 5 — Annulation, report, retard et non-présentation (No-Show)</h2>
                <ul>
                    <li>
                        <strong>Annulation ou report par le client (plus de 24h avant) :</strong> Gratuit
                        et sans frais depuis la rubrique <em>« Modifier la réservation »</em> du site ou via
                        le lien figurant dans l'e-mail de confirmation, muni de la référence de dossier.
                    </li>
                    <li>
                        <strong>Annulation tardive (moins de 24h avant) ou non-présentation (No-Show) :</strong>{' '}
                        [À COMPLÉTER : ex. « Toute annulation survenant moins de 24 heures avant le créneau
                        réservé ou toute absence non signalée entraîne la facturation ou la conservation de
                        50 % (ou 100 %) du montant de la prestation à titre d'indemnité d'immobilisation du
                        praticien »].
                    </li>
                    <li>
                        <strong>Retard du client :</strong> En cas de retard supérieur à 10 minutes, la
                        durée du massage pourra être réduite d'autant afin de ne pas pénaliser les clients
                        suivants, le tarif initial restant intégralement dû.
                    </li>
                </ul>

                <h2>Article 6 — Bons cadeaux</h2>
                <ul>
                    <li>
                        <strong>Durée de validité :</strong> Les bons cadeaux sont valables pendant{' '}
                        <strong>12 mois (1 an)</strong> à compter de leur date d'achat. Passé ce délai, ils
                        ne pourront être ni prolongés ni remboursés.
                    </li>
                    <li>
                        <strong>Conditions d'utilisation :</strong> Chaque bon comporte un code unique
                        (format <code>XXXX-XXXX-XXXX</code>), envoyé par e-mail dès la confirmation du paiement. Il est nominatif à titre indicatif mais librement{' '}
                        <strong>cessible au porteur</strong>. Il est valable sur l'ensemble des soins du
                        salon, utilisable en une ou plusieurs fois jusqu'à épuisement du solde, et n'est ni
                        remboursable ni échangeable contre des espèces.
                    </li>
                </ul>

                <h2>Article 7 — Droit de rétractation et exceptions légales</h2>
                <ul>
                    <li>
                        <strong>Réservation de massage à une date déterminée (Absence de rétractation) :</strong>{' '}
                        Conformément à l'article <strong>L.221-28 12°</strong> du Code de la consommation,
                        le droit de rétractation de 14 jours ne s'applique pas aux prestations d'activités
                        de loisirs ou de bien-être qui doivent être fournies à une date ou selon une
                        période déterminée.
                    </li>
                    <li>
                        <strong>Achat d'un bon cadeau en ligne (Droit de rétractation de 14 jours) :</strong>{' '}
                        Conformément à l'article L.221-18 du Code de la consommation, l'acheteur d'un bon
                        cadeau en ligne dispose d'un délai de 14 jours calendaires à compter de l'achat pour
                        exercer son droit de rétractation par e-mail à{' '}
                        <strong>cabinetfon@gmail.com</strong>, à condition que le bon
                        cadeau n'ait pas encore été utilisé (totalement ou partiellement) pour réserver une
                        séance.
                    </li>
                </ul>

                <h2>Article 8 — Abonnements annuels</h2>
                <ul>
                    <li>
                        <strong>Formules :</strong> abonnement de <strong>5 heures pour 300 €</strong> ou de{' '}
                        <strong>10 heures pour 600 €</strong>, utilisables sur l'ensemble des massages de la
                        carte.
                    </li>
                    <li>
                        <strong>Souscription et paiement :</strong> la demande d'abonnement peut être faite en
                        ligne ; elle est confirmée par un e-mail indiquant une référence unique (format{' '}
                        <code>ABO-XXXXXX</code>). Le prix est réglé au salon, par carte bancaire ou en
                        espèces. L'abonnement est activé au moment du règlement ; une demande non réglée ne
                        donne droit à aucune séance.
                    </li>
                    <li>
                        <strong>Durée :</strong> l'abonnement est valable <strong>12 mois</strong> à compter
                        de son activation. Il n'est pas reconduit automatiquement. Les heures non utilisées à
                        l'échéance sont perdues et ne donnent lieu à aucun remboursement.
                    </li>
                    <li>
                        <strong>Utilisation :</strong> l'abonnement est <strong>nominatif</strong>. Pour
                        réserver, le titulaire indique sa référence et l'adresse e-mail de l'abonnement ; la
                        durée du soin réservé est mise de côté sur les heures restantes, puis déduite une fois la
                        séance effectuée. Le solde peut être consulté
                        à tout moment sur la page « Abonnement ».
                    </li>
                    <li>
                        <strong>Annulation d'une séance :</strong> en cas d'annulation dans les conditions de
                        l'article 5 (plus de 24 heures avant le rendez-vous), les heures sont recréditées sur
                        l'abonnement.
                    </li>
                    <li>
                        <strong>Résiliation et remboursement :</strong> [À COMPLÉTER : conditions de
                        remboursement d'un abonnement réglé et non utilisé, ex. motif légitime dûment justifié].
                    </li>
                </ul>

                <h2 id="mediateur">Article 9 — Réclamations et Médiation de la consommation</h2>
                <p>
                    En cas de litige, le client doit d'abord adresser une réclamation écrite au service
                    client de Sayfon Thaï Massage à l'adresse <strong>cabinetfon@gmail.com</strong>.
                </p>
                <p>
                    Conformément aux articles L.612-1 et suivants du Code de la consommation, à défaut de
                    solution amiable dans un délai de 60 jours, le client peut saisir gratuitement le
                    médiateur de la consommation dont relève Sayfon Thaï Massage :
                </p>
                <ul>
                    <li>
                        <strong>Nom du médiateur :</strong> [À COMPLÉTER : ex. CM2C — Centre de la
                        Médiation de la Consommation de Conciliateurs de Justice]
                    </li>
                    <li>
                        <strong>Adresse postale :</strong> [À COMPLÉTER : ex. 49 Rue de Ponthieu, 75008 Paris]
                    </li>
                    <li>
                        <strong>Site internet :</strong> [À COMPLÉTER : ex. https://www.cm2c.net]
                    </li>
                </ul>
                <p>
                    Les consommateurs européens peuvent également consulter le portail d'information de la
                    Commission européenne relatif aux organismes de règlement extrajudiciaire des litiges :{' '}
                    <a
                        href="https://consumer-redress.ec.europa.eu/index_fr"
                        target="_blank"
                        rel="noreferrer"
                    >
                        https://consumer-redress.ec.europa.eu/index_fr
                    </a>{' '}
                    (successeur de la plateforme européenne RLL).
                </p>

                <h2>Article 10 — Droit applicable</h2>
                <p>
                    Les présentes CGV sont soumises au droit français. Tout litige relatif à leur
                    interprétation ou exécution relève des tribunaux français compétents.
                </p>
            </div>
        </main>
    );
}

export function ConfidentialitePage() {
    return (
        <main>
            <header className="banner">
                <h1 className="text-4xl font-bold mb-4" style={{ textAlign: 'center' }}>
                    Politique de Confidentialité (RGPD)
                </h1>
            </header>

            <div className="legal-page-container">
                <p>
                    <strong>Sayfon Thaï Massage</strong> attache une importance particulière à la protection de
                    vos données personnelles, conformément au Règlement (UE) 2016/679 (RGPD) et à la loi
                    Informatique et Libertés modifiée.
                </p>

                <h2>1. Responsable du traitement</h2>
                <p>
                    Le responsable du traitement est <strong>[À COMPLÉTER : Raison sociale de Sayfon Thaï Massage]</strong>,
                    situé au 103 Rue de Sèvres, Galerie le Sévrien, 75006 Paris — Contact DPO / Données
                    personnelles : <strong>cabinetfon@gmail.com</strong>.
                </p>

                <h2>2. Données collectées, finalités, bases légales et durées de conservation</h2>
                <table className="legal-table">
                    <thead>
                        <tr>
                            <th>Finalité</th>
                            <th>Données traitées</th>
                            <th>Base légale (Art. 6 RGPD)</th>
                            <th>Durée de conservation</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td>Gestion des réservations, modifications, rappels et bons cadeaux</td>
                            <td>Nom, prénom, e-mail, téléphone, prestation, date, créneau, code cadeau</td>
                            <td>Exécution du contrat (Art. 6.1.b)</td>
                            <td>3 ans à compter du dernier rendez-vous ou de la fin de validité du bon</td>
                        </tr>
                        <tr>
                            <td>Facturation, comptabilité et gestion des paiements</td>
                            <td>Identité, historique des transactions, justificatifs</td>
                            <td>Obligation légale (Art. 6.1.c — Code de commerce)</td>
                            <td>10 ans (pièces comptables)</td>
                        </tr>
                        <tr>
                            <td>Envoi d'offres commerciales et newsletter</td>
                            <td>Prénom, adresse e-mail</td>
                            <td>Consentement explicite (Art. 6.1.a)</td>
                            <td>3 ans à compter du dernier contact ou jusqu'au retrait du consentement</td>
                        </tr>
                        <tr>
                            <td>Gestion des cookies et traceurs</td>
                            <td>Préférences de consentement</td>
                            <td>Consentement / Intérêt légitime technique</td>
                            <td>6 mois maximum (recommandation CNIL)</td>
                        </tr>
                    </tbody>
                </table>

                <h2>3. Données sensibles (Article 9 RGPD)</h2>
                <p>
                    Sayfon Thaï Massage ne collecte <strong>aucune donnée de santé</strong> via son site internet.
                    Les éventuelles contre-indications (grossesse, allergies, douleurs) sont recueillies
                    uniquement oralement lors de l'accueil au salon afin d'adapter le soin, sans
                    enregistrement informatique.
                </p>

                <h2>4. Destinataires et sous-traitants</h2>
                <p>
                    Vos données sont strictement destinées au personnel habilité de Sayfon Thaï Massage et à nos
                    sous-traitants techniques encadrés par contrat conforme à l'article 28 du RGPD :
                </p>
                <ul>
                    <li><strong>Hébergement web :</strong> Vercel Inc. (États-Unis) pour les pages du site ; Railway Corporation (États-Unis, serveurs dans l'Union européenne) pour les réservations et la base de données. Les transferts éventuels hors de l'Union européenne sont encadrés par les clauses contractuelles types de la Commission européenne.</li>
                    <li><strong>Prestataire de paiement sécurisé :</strong> Stripe Payments Europe Ltd. (paiement des bons cadeaux)</li>
                    <li><strong>Routage d'e-mails transactionnels / newsletter :</strong> Brevo (Sendinblue SAS, France)</li>
                    <li><strong>Cartographie (uniquement après consentement) :</strong> Google Ireland Ltd.</li>
                </ul>

                <h2>5. Vos droits et réclamation auprès de la CNIL</h2>
                <p>
                    Vous disposez des droits d'<strong>accès</strong>, de <strong>rectification</strong>,
                    d'<strong>effacement</strong>, de <strong>limitation</strong>, d'<strong>opposition</strong>{' '}
                    et de <strong>portabilité</strong> de vos données, ainsi que du droit de définir des
                    directives relatives au sort de vos données après votre décès.
                </p>
                <p>
                    Pour exercer vos droits, écrivez à <strong>cabinetfon@gmail.com</strong>{' '}
                    ou par courrier chez Sayfon Thaï Massage, 103 Rue de Sèvres, 75006 Paris. Une réponse vous sera
                    adressée sous 1 mois maximum. Si vous estimez que vos droits ne sont pas respectés, vous
                    pouvez introduire une réclamation auprès de la <strong>CNIL</strong> (
                    <a href="https://www.cnil.fr" target="_blank" rel="noreferrer">
                        www.cnil.fr
                    </a>{' '}
                    — 3 Place de Fontenoy, TSA 80715, 75334 Paris Cedex 07).
                </p>
            </div>
        </main>
    );
}

export function PolitiqueCookiesPage() {
    const { openSettings } = useCookies();

    return (
        <main>
            <header className="banner">
                <h1 className="text-4xl font-bold mb-4" style={{ textAlign: 'center' }}>
                    Politique de Cookies
                </h1>
            </header>

            <div className="legal-page-container">
                <p>
                    Lors de votre navigation sur le site de <strong>Sayfon Thaï Massage</strong>, des cookies ou
                    espaces de stockage local (<code>localStorage</code>) peuvent être enregistrés sur
                    votre terminal.
                </p>

                <h2>1. Liste des traceurs utilisés</h2>
                <table className="legal-table">
                    <thead>
                        <tr>
                            <th>Nom / Technologie</th>
                            <th>Catégorie</th>
                            <th>Finalité</th>
                            <th>Durée</th>
                            <th>Consentement</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td><code>sayfon_cookie_consent_v1</code> (localStorage)</td>
                            <td>Strictement nécessaire</td>
                            <td>Mémorise votre choix d'acceptation ou de refus des cookies</td>
                            <td>6 mois</td>
                            <td>Exempté (CNIL)</td>
                        </tr>
                        <tr>
                            <td><code>reservationsActives</code> / <code>bonsCadeauxActifs</code></td>
                            <td>Strictement nécessaire</td>
                            <td>Assure le suivi de votre réservation et l'application de votre bon cadeau</td>
                            <td>Session / 12 mois</td>
                            <td>Exempté (CNIL)</td>
                        </tr>
                        <tr>
                            <td>Cookies Google Maps (<code>NID</code>, <code>CONSENT</code>)</td>
                            <td>Service tiers (Cartographie)</td>
                            <td>Affichage de la carte interactive d'accès au salon sur la page d'accueil</td>
                            <td>Jusqu'à 6 mois (Google)</td>
                            <td><strong>Obligatoire</strong></td>
                        </tr>
                        <tr>
                            <td>[À COMPLÉTER si ajouté : Analytics]</td>
                            <td>Mesure d'audience</td>
                            <td>Statistiques de fréquentation anonymisées</td>
                            <td>6 mois max</td>
                            <td><strong>Obligatoire</strong></td>
                        </tr>
                    </tbody>
                </table>

                <h2>2. Modifier vos préférences à tout moment</h2>
                <p>
                    Vous pouvez retirer votre consentement ou modifier vos choix à tout moment avec la même
                    simplicité qu'au moment de votre première visite :
                </p>
                <button type="button" className="cookie-btn" onClick={openSettings}>
                    Gérer mes préférences de cookies
                </button>
            </div>
        </main>
    );
}