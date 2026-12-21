import {Link} from "react-router-dom";
import { CalendarCheck, Gift, House, Ticket } from "lucide-react";


export function Header(){


    return(
        <header>
            <div className="Head">
                <div className="imgHead">
                    <Link to="/">
                    <img src="/logo.png" alt="Sayfon Thaï Spa" width={60} />
                    </Link>
                </div>
                <div className="welcomeHead">
                    <a href="/Home">Sayfon Thaï Massage</a>
                </div>
                <div className="inHead">
                    <Link to='/Home' className="head-lien" title="Accueil">
                        <House size={30} color="#d15a06" />
                        <span className="head-libelle">Accueil</span>
                    </Link>
                    <Link to='/Gift' className="head-lien" title="Bon cadeau">
                        <Gift size={30} color="#d15a06"/>
                        <span className="head-libelle">Bon cadeau</span>
                    </Link>
                    <Link to='/modifier-reservation' className="head-lien" title="Gérer ma réservation">
                        <CalendarCheck size={30} color="#d15a06" />
                        <span className="head-libelle">Ma réservation</span>
                    </Link>
                    <Link to='/abonnement' className="head-lien" title="Abonnement annuel">
                        <Ticket size={30} color="#d15a06" />
                        <span className="head-libelle">Abonnement</span>
                    </Link>

                </div>
            </div>

        </header>
    )
}

export default Header;