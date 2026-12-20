import MainLayout from './layouts/MainLayout';
import { Routes, Route } from "react-router-dom";
import Home from './pages/Home';
import './App.css';
import Log from './pages/log';
import { EspacePraticien } from './admin/EspacePraticien';
import { TableauDeBord } from './admin/TableauDeBord';
import { Planning } from './admin/Planning';
import { Clients } from './admin/Clients';
import { Abonnements as AbonnementsAdmin } from './admin/Abonnements';
import { Ventes } from './admin/Ventes';
import { BonsCadeaux } from './admin/BonsCadeaux';
import { Securite } from './admin/Securite';
import { Agenda } from './admin/Agenda';
import Reservation1 from './pages/thaïtraditionnel';
import Reservation2 from './pages/thaïhuilec';
import Reservation4 from './pages/huile&pierre';
import { Reservation5 } from './pages/visage';
import { Reservation6 } from './pages/dostête';
import { Reservation3 } from './pages/pieds';
import { Reservation7 } from './pages/decouverte';
import { BonCadeau } from './pages/Gift';
import { Commander } from './pages/Commande';
import { ModifierReservation } from './pages/ModifierReservation';
import { Abonnement } from './pages/Abonnement';
import {
  MentionsLegalesPage,
  CGVPage,
  ConfidentialitePage,
  PolitiqueCookiesPage,
} from './pages/LegalPages';
import { CookieProvider } from './context/CookieContext';

function App() {
  return (
    <CookieProvider>
      <Routes>
        {/* Espace praticien : mise en page dédiée, sans l'en-tête ni le pied de page du site */}
        <Route path="/espace" element={<EspacePraticien />}>
          <Route index element={<TableauDeBord />} />
          <Route path="planning" element={<Planning />} />
          <Route path="clients" element={<Clients />} />
          <Route path="abonnements" element={<AbonnementsAdmin />} />
          <Route path="ventes" element={<Ventes />} />
          <Route path="bons-cadeaux" element={<BonsCadeaux />} />
          <Route path="agenda" element={<Agenda />} />
          <Route path="securite" element={<Securite />} />
        </Route>
        <Route element={<MainLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/Home" element={<Home />} />
          <Route path="/log" element={<Log />} />
          <Route path="/Gift" element={<BonCadeau />} />
          <Route path="/bon-cadeau/paiement" element={<BonCadeau />} />
          <Route path="/abonnement" element={<Abonnement />} />
          <Route path="/commander" element={<Commander />} />
          <Route path="/modifier-reservation" element={<ModifierReservation />} />
          <Route path="/reservation1" element={<Reservation1 />} />
          <Route path="/reservation2" element={<Reservation2 />} />
          {/* Ancien soin retiré de la carte (massage aux pieds) */}
          <Route path="/reservation3" element={<Reservation3 />} />
          <Route path="/reservation4" element={<Reservation4 />} />
          <Route path="/reservation5" element={<Reservation5 />} />
          <Route path="/reservation6" element={<Reservation6 />} />
          <Route path="/reservation7" element={<Reservation7 />} />

          {/* Pages légales & résiliation */}
          <Route path="/mentions-legales" element={<MentionsLegalesPage />} />
          <Route path="/cgv" element={<CGVPage />} />
          <Route path="/confidentialite" element={<ConfidentialitePage />} />
          <Route path="/politique-cookies" element={<PolitiqueCookiesPage />} />
    

          <Route path="*" element={<div>404. Page not found.</div>} />
        </Route>
      </Routes>
    </CookieProvider>
  );
}

export default App;