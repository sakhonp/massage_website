import { useEffect } from 'react';
import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { adminApi, session, useCharge } from './apiAdmin';
import './admin.css';

interface Moi {
    email: string;
    nom: string | null;
    totpActif: boolean;
    cabinet: string;
}

const ONGLETS = [
    { to: '/espace', label: "Aujourd'hui", fin: true },
    { to: '/espace/planning', label: 'Planning' },
    { to: '/espace/clients', label: 'Clients' },
    { to: '/espace/abonnements', label: 'Abonnements' },
    { to: '/espace/ventes', label: 'Ventes' },
    { to: '/espace/bons-cadeaux', label: 'Bons cadeaux' },
    { to: '/espace/agenda', label: 'Agenda' },
    { to: '/espace/securite', label: 'Sécurité' },
];

/** Mise en page de l'espace praticien (hors en-tête et pied de page du site public). */
export function EspacePraticien() {
    const navigate = useNavigate();
    const connecte = !!session.get();
    const { data: moi } = useCharge(() => (connecte ? adminApi<Moi>('/moi') : Promise.resolve(null)), 'moi');

    // Le site public réserve 70 px en haut de page pour son en-tête fixe : inutile ici.
    useEffect(() => {
        document.body.classList.add('esp-body');
        return () => document.body.classList.remove('esp-body');
    }, []);

    if (!connecte) return <Navigate to="/log" replace />;

    const deconnexion = () => {
        session.clear();
        navigate('/log', { replace: true });
    };

    return (
        <div className="esp">
            <header className="esp-entete">
                <div className="esp-entete-titre">
                    <img src="/logo.svg" alt="" width={34} height={26} />
                    <div>
                        <strong>{moi?.cabinet ?? 'Espace praticien'}</strong>
                        <span>{moi?.email}</span>
                    </div>
                </div>
                <button className="esp-btn esp-btn-discret" onClick={deconnexion}>
                    Déconnexion
                </button>
            </header>
            <nav className="esp-onglets" aria-label="Sections de l'espace praticien">
                {ONGLETS.map((o) => (
                    <NavLink key={o.to} to={o.to} end={o.fin} className={({ isActive }) => (isActive ? 'actif' : '')}>
                        {o.label}
                    </NavLink>
                ))}
            </nav>
            <main className="esp-contenu">
                <Outlet />
            </main>
        </div>
    );
}

export default EspacePraticien;
