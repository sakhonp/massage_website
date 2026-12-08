import Header from '../component/Header';
import { Outlet } from 'react-router-dom';
import Footer from '../component/Footer';
import { CookieBanner } from '../component/CookieBanner';

const MainLayout = () => {
    return (
        <div>
            <Header />
            <main>
                <Outlet/>
            </main>
            <Footer />
            <CookieBanner />
        </div>

    );
}

export default MainLayout;