import { useNavigate } from "react-router-dom";
import { useCookies } from "../context/CookieContext";

export function Home() {
  const navigate = useNavigate();
  const { preferences, saveCustomPreferences, openSettings } = useCookies();

  const handleGoTo = (path: string) => {
    navigate(path);
  };

  return (
    <main className="grid grid-cols-1 md:grid-cols-3 gap-6">
      <header className="banner">
        <h1 className="text-4xl font-bold mb-4" style={{ textAlign: "center" }}>
          Bienvenue chez Sayfon Thaï Massage
        </h1>
      </header>

      <section className="formules-container">
        <div className="FormuleVedette">
          <img src="/abonnement.webp" alt="Abonnement annuel" />
          <div className="paddF1">
            <span className="badge-decouverte">5 h pour 300 € • 10 h pour 600 €</span>
            <h1 className="h1inF1">Abonnement annuel</h1>
            <div className="inF1">
              <p>
                Des heures de massage à utiliser pendant un an, sur tous les soins
                de la carte. Réglé au salon, activé dès le paiement.
              </p>
            </div>
            <div className="vedette-actions">
              <button onClick={() => handleGoTo("/abonnement")} className="button1F1">
                Découvrir l'abonnement
              </button>
              <button onClick={() => handleGoTo("/modifier-reservation")} className="button2F1">
                Modifier la réservation
              </button>
            </div>
          </div>
        </div>

        {/* 0. Massage découverte */}
        <div className="Formule1">
          <img src="/decouverte.webp" alt="Massage découverte" />
          <div className="paddF1">
            <h1 className="h1inF1">Massage découverte</h1>
            <div className="inF1">
              <p>
                30 minutes pour découvrir l'univers du salon et relâcher les
                tensions : idéal pour une première visite.
              </p>
            </div>
            <button onClick={() => handleGoTo("/reservation7")} className="button1F1">
              Voir les détails
            </button>
            <button onClick={() => handleGoTo("/modifier-reservation")} className="button2F1">
              Modifier la réservation
            </button>
            <br />
          </div>
        </div>

        {/* 1. Thaï traditionnel */}
        <div className="Formule1">
          <img src="/thai-traditionnel.webp" alt="Massage Thaï traditionnel" />
          <div className="paddF1">
            <h1 className="h1inF1">Thaï traditionnel</h1>
            <div className="inF1">
              <p>
                Un soin ancestral alliant pressions profondes et étirements doux
                pour dénouer vos tensions et revitaliser le corps.
              </p>
            </div>
            <button onClick={() => handleGoTo("/reservation1")} className="button1F1">
              Voir les détails
            </button>
            <button onClick={() => handleGoTo("/modifier-reservation")} className="button2F1">
              Modifier la réservation
            </button>
            <br />
          </div>
        </div>

        {/* 2. Thaï aux huiles chaudes */}
        <div className="Formule1">
          <img src="/thai-huiles-chaudes.webp" alt="Massage Thaï aux huiles chaudes" />
          <div className="paddF1">
            <h1 className="h1inF1">Thaï aux huiles chaudes</h1>
            <div className="inF1">
              <p>
                L'alliance des techniques thaïlandaises et d'huiles tièdes pour
                détendre les muscles et apaiser l'esprit durablement.
              </p>
            </div>
            <button onClick={() => handleGoTo("/reservation2")} className="button1F1">
              Voir les détails
            </button>
            <button onClick={() => handleGoTo("/modifier-reservation")} className="button2F1">
              Modifier la réservation
            </button>
            <br />
          </div>
        </div>

        {/* 4. Thaï huiles & pierres chaudes */}
        <div className="Formule1">
          <img src="/huiles-pierres-chaudes.webp" alt="Massage thaï aux huiles et pierres chaudes" />
          <div className="paddF1">
            <h1 className="h1inF1">Thaï huiles & pierres chaudes</h1>
            <div className="inF1">
              <p>
                La chaleur des pierres volcaniques associée aux huiles tièdes
                pour dissoudre le stress et relâcher le corps entier.
              </p>
            </div>
            <button onClick={() => handleGoTo("/reservation4")} className="button1F1">
              Voir les détails
            </button>
            <button onClick={() => handleGoTo("/modifier-reservation")} className="button2F1">
              Modifier la réservation
            </button>
            <br />
          </div>
        </div>

        {/* 5. Massage visage */}
        <div className="Formule1">
          <img src="/gua-sha-visage.webp" alt="Massage visage au Gua Sha" />
          <div className="paddF1">
            <h1 className="h1inF1">Visage au Gua Sha</h1>
            <div className="inF1">
              <p>
                Un rituel délicat associant la pierre de Gua Sha et les points
                d'acupression pour illuminer le teint et détendre les traits.
              </p>
            </div>
            <button onClick={() => handleGoTo("/reservation5")} className="button1F1">
              Voir les détails
            </button>
            <button onClick={() => handleGoTo("/modifier-reservation")} className="button2F1">
              Modifier la réservation
            </button>
            <br />
          </div>
        </div>

        {/* 6. Tête, bras, épaules & mains */}
        <div className="Formule1">
          <img src="/tete-bras-epaules.webp" alt="Massage tête, bras, épaules et mains" />
          <div className="paddF1">
            <h1 className="h1inF1">Tête, bras, épaules & mains</h1>
            <div className="inF1">
              <p>
                Un soin ciblé sur le haut du corps pour libérer la nuque et les
                épaules, délier bras et mains et apaiser la fatigue mentale.
              </p>
            </div>
            <button onClick={() => handleGoTo("/reservation6")} className="button1F1">
              Voir les détails
            </button>
            <button onClick={() => handleGoTo("/modifier-reservation")} className="button2F1">
              Modifier la réservation
            </button>
            <br />
          </div>
        </div>
      </section>

      <div className="presentation">
        <div className="forpresentation">
          <h2 className="animation">A propos de nous :</h2>
          <div className="inpresentation">
            <p className="animation">
              Un nouveau salon chaleureux qui vous fera plongez dans la culture thaïlandaise
            </p>
            <p className="animation">
              Plus de 20 ans d'éxperience réunis pour vous satisfaire
            </p>
            <p className="animation">
              Des masseuses dévouer, passioner et acceuillante
            </p>
          </div>
        </div>
        <div className="imgprez ">
          <img src="/presentation.webp" alt="Accueil traditionnel thaï" width="350" height="350" />
        </div>
      </div>

      <div className="Salon">
        <div className="imageSalon">
          <img src="/ambiance-salon.webp" alt="Ambiance du salon" />
        </div>
        <div className="Salondroite">
          <h2 className="animation">Notre salon</h2>
          <div className="insalon">
            <h6 className="animation">Un havre de paix au cœur de la ville</h6>
            <p className="animation ">
              Plongez dans une atmosphère apaisante où chaque détail a été pensé pour votre bien-être. Notre salon vous accueille dans un cadre élégant et intime pour une véritable parenthèse de relaxation.
            </p>
          </div>
        </div>
      </div>

      <div className="map">
        <div className="lieu">
          <h2>Retrouvez-nous</h2>
          <span className="badge-arrondissement">
            <p>Dans le 6<sup>e</sup> arrondissement</p>
          </span>
          <div className="adresse-detail">
            <h6>ADRESSE</h6>
            <p>103 Rue de Sèvres, Galerie le Sévrien</p>
            <p className="code-postal">75006 Paris</p>
            <h6>ACCÈS &amp; TRANSPORTS</h6>
            <ul className="transports-liste">
              <li>
                <span className="transport-badges">
                  <span className="metro10" aria-hidden="true">10</span>
                </span>
                <span>
                  <strong>Métro Vaneau</strong> (ligne 10) : à 2 min à pied
                </span>
              </li>
              <li>
                <span className="transport-badges">
                  <span className="metro10" aria-hidden="true">10</span>
                  <span className="metro13" aria-hidden="true">13</span>
                </span>
                <span>
                  <strong>Métro Duroc</strong> (lignes 10 et 13) : environ 5 min à pied
                </span>
              </li>
              <li>
                <span className="transport-badges">
                  <span className="metro10" aria-hidden="true">10</span>
                  <span className="metro12" aria-hidden="true">12</span>
                </span>
                <span>
                  <strong>Métro Sèvres-Babylone</strong> (lignes 10 et 12) : environ 8 min à pied
                </span>
              </li>
              <li>
                <span className="transport-badges">
                  <span className="Bus" aria-hidden="true">BUS</span>
                </span>
                <span>
                  <strong>Bus 70 et 86</strong>, arrêt Vaneau – Saint-Romain
                </span>
              </li>
            </ul>
            <p className="transports-pmr">
              ♿ Mobilité réduite : les bus parisiens sont accessibles en fauteuil roulant, la station de métro
              Vaneau ne l'est pas (escaliers). N'hésitez pas à nous contacter pour préparer votre venue.
            </p>
          </div>
        </div>

        <div className="gglemaps">
          {preferences.tiersCartes ? (
            <iframe
              src="https://www.google.com/maps?q=103%20Rue%20de%20S%C3%A8vres%2C%2075006%20Paris&output=embed"
              width="100%"
              height="100%"
              style={{ border: 0 }}
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              title="Adresse de Sayfon Thaï Massage"
            />
          ) : (
            <div className="maps-consent-placeholder">
              <p>
                <strong>Plan interactif Google Maps désactivé</strong>
              </p>
              <p>
                Le chargement de la carte Google Maps nécessite votre accord préalable (dépôt de cookies tiers).
              </p>
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", justifyContent: "center" }}>
                <button
                  type="button"
                  className="cookie-btn"
                  onClick={() =>
                    saveCustomPreferences({
                      tiersCartes: true,
                      mesureAudience: preferences.mesureAudience,
                    })
                  }
                >
                  Afficher la carte Google Maps
                </button>
                <button type="button" className="cookie-btn" onClick={openSettings}>
                  Gérer mes cookies
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

export default Home;