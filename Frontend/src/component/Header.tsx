import {Link} from "react-router-dom";
import { Gift, House, Ticket, Users } from "lucide-react";


export function Header(){


    return(
        <header>
            <div className="Head">
                <div className="imgHead">
                    <Link to="/">
                    <img src="/logo.png" alt="Sayfon Thaï Spa" width={72} />
                    </Link>
                </div>
                <div className="welcomeHead">
                    <a href="/Home">Sayfon Thaï Massage</a>
                </div>
                <div className="inHead">
                    <Link to='/Home' className="home-icon-link" title="accueil" > 
                        <House size={30} color="#d15a06" />
                    </Link>
                    <Link to='/Gift' className="Users-icon-link" title="Bon cadeau"> 
                        <Gift size={30} color="#d15a06"/>
                    </Link>
                    <Link to='/abonnement' className="Users-icon-link" title="Abonnement annuel">
                        <Ticket size={30} color="#d15a06" />
                    </Link>
                    <Link to='/log' className="Users-icon-link" title="Espace praticien"> 
                        <Users size={30} color="#d15a06" />
                    </Link>
                    
                </div>
            </div>

        </header>
    )
}

export default Header;