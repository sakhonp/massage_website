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
          Bienvenue au salon de Fon
        </h1>
      </header>

      <section className="formules-container">
        <div className="FormuleVedette">
          <img src="/massage_image_f1.webp" alt="Abonnement annuel" />
          <div className="paddF1">
            <span className="badge-decouverte">✨ 5 h pour 300 € • 10 h pour 600 €</span>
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
          <img src="/massage_image_f1.webp" alt="Massage découverte" />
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
          <img src="/massage_image_f1.webp" alt="Massage Thaï traditionnel" />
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
          <img src="/massage_image_f1.webp" alt="Massage Thaï aux huiles chaudes" />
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
          <img src="/massage_image_f1.webp" alt="Massage thaï aux huiles et pierres chaudes" />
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
          <img src="/massage_image_f1.webp" alt="Massage visage au Gua Sha" />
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
          <img src="/massage_image_f1.webp" alt="Massage tête, bras, épaules et mains" />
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
          <img src="/masseusethai.webp" alt="Masseuse thaïlandaise Fon's Lounge" width="350" height="350" />
        </div>
      </div>

      <div className="Salon">
        <div className="imageSalon">
          <img src="/masseusethai.webp" alt="Intérieur du salon Fon's Lounge" />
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
            <p>101 Rue de Sèvres, Galerie le Sévrien</p>
            <p className="code-postal">75006 Paris</p>
            <h6>ACCESSIBILTES</h6>
            <div className="transports">
              <span className="metro10">10</span>
              <span className="metro12">12</span>
              <span className="Bus">BUS</span>
            </div>
          </div>
        </div>

        <div className="gglemaps">
          {preferences.tiersCartes ? (
            <iframe
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d10502.061239471628!2d2.3025352909616794!3d48.84838324801315!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x47e6702d322a81f1%3A0x59109935fcb19e4e!2s101%20Rue%20de%20S%C3%A8vres%20Galerie%20le%20Sevrien%2C%2075006%20Paris!5e0!3m2!1sfr!2sfr!4v1792790807286!5m2!1sfr!2sfr"
              width="100%"
              height="100%"
              style={{ border: 0 }}
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              title="Adresse Fon's Lounge"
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