import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

export function Reservation3() {
    const [openCard, setOpenCard] = useState<number | null>(null);
    const navigate = useNavigate();
    const location = useLocation();

    const toggleCard = (index: number) => {
        setOpenCard(openCard === index ? null : index);
    };

    const categories = [
        { nom: "Thaï traditionnel", path: "/reservation1" },
        { nom: "Huiles chaudes", path: "/reservation2" },
        { nom: "Massage aux pieds", path: "/reservation3" },
        { nom: "Huiles & pierres chaudes", path: "/reservation4" },
        { nom: "Massage visage", path: "/reservation5" },
        { nom: "Dos & Tête", path: "/reservation6" },
        { nom: "Massage découverte", path: "/reservation7" },
    ];

    const formules = [
        {
            duree: "30 min",
            prix: 50,
            description:
                "Une pause détente express associant la chaleur enveloppante des huiles tièdes à des manœuvres fluides sur le dos, la nuque et les épaules pour apaiser rapidement les tensions."
        },
        {
            duree: "1H",
            prix: 75,
            description:
                "L'alliance des pressions thaïlandaises et des huiles chaudes appliquées sur l'ensemble du corps pour dénouer les muscles en profondeur, nourrir la peau et procurer un bien-être immédiat."
        },
        {
            duree: "1H30",
            prix: 90,
            description:
                "Un soin enveloppant et profond où la chaleur des huiles permet d'insister lentement sur chaque zone tendue, favorisant un relâchement musculaire complet et une évasion sensorielle durable."
        },
        {
            duree: "2H",
            prix: 120,
            description:
                "Le rituel absolu aux huiles chaudes : deux heures de manœuvres fluides, de pressions glissées et d'étirements doux des pieds à la tête pour une régénération totale du corps et de l'esprit."
        }
    ];

    return (
        <main>
            <header className="banner">
                <h1 className="text-4xl font-bold mb-4" style={{ textAlign: "center" }}>
                    Massage aux pieds
                </h1>
            </header>

            <section className="autreCat">
                <div className="autreCat-header">
                    <button className="btn-retour" onClick={() => navigate('/')}>
                        ← Tous les soins
                    </button>
                    <span className="autreCat-titre">Types de massage :</span>
                </div>

                <div className="autreCat-liste">
                    {categories.map((cat) => (
                        <button
                            key={cat.path}
                            onClick={() => navigate(cat.path)}
                            className={location.pathname.toLowerCase() === cat.path ? "actif" : ""}
                        >
                            {cat.nom}
                        </button>
                    ))}
                </div>
            </section>

            <section className="formules-container2">
                {formules.map((item, index) => {
                    const isExpanded = openCard === index;
                    return (
                        <div className="Reservation" key={item.duree}>
                            <img
                                src="/ayurveda-thai-massage-at-spa-salon-health-care-concept.webp"
                                alt={`Massage Thaï aux huiles chaudes ${item.duree}`}
                            />
                            <h1>{item.duree}</h1>
                            <p
                                onClick={() => toggleCard(index)}
                                style={{ cursor: "pointer", padding: "0 15px" }}
                            >
                                {isExpanded ? item.description : `${item.description.slice(0, 80)}... `}
                                <span style={{ color: "#d15a06", fontWeight: "bold" }}>
                                    {isExpanded ? "Voir moins" : "Lire la suite"}
                                </span>
                            </p>
                             <button className="test" onClick={() => navigate('/commander', {
                                        state: {
                                            soin: "Massage Thaï traditionnel",
                                            duree: item.duree,
                                            prix: item.prix
                                        }
                                    })
                                }
                            >
                            Réserver — {item.prix} €
                        </button>
                        </div>
                    );
                })}
            </section>
        </main>
    );
}

export default Reservation3;