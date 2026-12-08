import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, duree, euros, messageErreur, type Soin } from '../api';
import { CATEGORIES, type SelectionSoin } from '../catalogue';

interface Props {
    titre: string;
    categorie: string;
    image: string;
    /** Description affichée pour chaque durée (clé = minutes). */
    descriptions: Record<number, string>;
}

/**
 * Page d'une catégorie de soins : durées et prix viennent de l'API (/soins),
 * pour que le prix affiché soit toujours celui qui sera facturé.
 */
export function CategorieSoins({ titre, categorie, image, descriptions }: Props) {
    const navigate = useNavigate();
    const location = useLocation();
    const [openCard, setOpenCard] = useState<number | null>(null);
    const [soins, setSoins] = useState<Soin[] | null>(null);
    const [erreur, setErreur] = useState('');

    useEffect(() => {
        let actif = true;
        api<Soin[]>('/soins')
            .then((liste) => actif && setSoins(liste.filter((s) => s.categorie === categorie)))
            .catch((e) => actif && setErreur(messageErreur(e)));
        return () => {
            actif = false;
        };
    }, [categorie]);

    const reserver = (s: Soin) => {
        const selection: SelectionSoin = { soinId: s.id, soin: titre, dureeMinutes: s.dureeMinutes, prixTTCCents: s.prixTTCCents };
        navigate('/commander', { state: selection });
    };

    return (
        <main>
            <header className="banner">
                <h1 className="text-4xl font-bold mb-4" style={{ textAlign: 'center' }}>
                    {titre}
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
                    {CATEGORIES.map((cat) => (
                        <button
                            key={cat.path}
                            onClick={() => navigate(cat.path)}
                            className={location.pathname.toLowerCase() === cat.path ? 'actif' : ''}
                        >
                            {cat.nom}
                        </button>
                    ))}
                </div>
            </section>

            {erreur && <p className="message-etat">{erreur}</p>}
            {!erreur && soins === null && <p className="message-etat">Chargement de la carte…</p>}
            {soins && soins.length === 0 && <p className="message-etat">Ce soin n'est pas disponible pour le moment.</p>}

            <section className="formules-container2">
                {soins?.map((s, index) => {
                    const isExpanded = openCard === index;
                    const description = descriptions[s.dureeMinutes] ?? '';
                    return (
                        <div className="Reservation" key={s.id}>
                            <img src={image} alt={`${titre} ${duree(s.dureeMinutes)}`} />
                            <h1>{duree(s.dureeMinutes)}</h1>
                            {description && (
                                <p onClick={() => setOpenCard(isExpanded ? null : index)} style={{ cursor: 'pointer', padding: '0 15px' }}>
                                    {isExpanded || description.length <= 80 ? description : `${description.slice(0, 80)}... `}
                                    {description.length > 80 && (
                                        <span style={{ color: '#d15a06', fontWeight: 'bold' }}>{isExpanded ? 'Voir moins' : 'Lire la suite'}</span>
                                    )}
                                </p>
                            )}
                            <button className="test" onClick={() => reserver(s)}>
                                Réserver — {euros(s.prixTTCCents)}
                            </button>
                        </div>
                    );
                })}
            </section>
        </main>
    );
}

export default CategorieSoins;
