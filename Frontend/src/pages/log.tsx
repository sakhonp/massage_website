import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api, messageErreur } from '../api';
import { appareilConfiance, session } from '../admin/apiAdmin';
import '../admin/admin.css';

type Reponse =
    | { etape: 'CONNECTE'; accessToken: string; jetonAppareil?: string }
    | { etape: 'CODE_2FA'; jeton: string }
    | { etape: 'ACTIVATION_2FA'; jeton: string };

interface Activation {
    secret: string;
    qrCode: string;
}

/** Connexion à l'espace praticien : mot de passe, puis code de double authentification. */
export function Log() {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const [etape, setEtape] = useState<'MOT_DE_PASSE' | 'CODE_2FA' | 'ACTIVATION_2FA'>('MOT_DE_PASSE');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [jeton, setJeton] = useState('');
    const [code, setCode] = useState('');
    const [activation, setActivation] = useState<Activation | null>(null);
    const [memoriser, setMemoriser] = useState(false);
    const [erreur, setErreur] = useState('');
    const [envoi, setEnvoi] = useState(false);

    if (session.get()) return <Navigate to="/espace" replace />;

    const suite = async (r: Reponse) => {
        setCode('');
        if (r.etape === 'CONNECTE') {
            if (r.jetonAppareil) appareilConfiance.set(r.jetonAppareil);
            session.set(r.accessToken);
            navigate('/espace', { replace: true });
            return;
        }
        // Code demandé alors qu'un jeton d'appareil était présent : il est expiré ou révoqué.
        appareilConfiance.clear();
        setJeton(r.jeton);
        setEtape(r.etape);
        if (r.etape === 'ACTIVATION_2FA') {
            setActivation(await api<Activation>('/admin/auth/2fa/initier', { method: 'POST', body: { jeton: r.jeton } }));
        }
    };

    const soumettre = async (e: React.FormEvent) => {
        e.preventDefault();
        setErreur('');
        setEnvoi(true);
        try {
            if (etape === 'MOT_DE_PASSE') {
                const jetonAppareil = appareilConfiance.get() ?? undefined;
                await suite(await api<Reponse>('/admin/auth/login', { method: 'POST', body: { email: email.trim(), password, jetonAppareil } }));
                setPassword('');
            } else {
                const chemin = etape === 'CODE_2FA' ? '/admin/auth/2fa' : '/admin/auth/2fa/activer';
                await suite(await api<Reponse>(chemin, { method: 'POST', body: { jeton, code, memoriser } }));
            }
        } catch (err) {
            setErreur(messageErreur(err));
            if (/expirée/.test(messageErreur(err))) recommencer();
        } finally {
            setEnvoi(false);
        }
    };

    const recommencer = () => {
        setEtape('MOT_DE_PASSE');
        setJeton('');
        setCode('');
        setActivation(null);
    };

    return (
        <main className="esp-connexion">
            <form className="esp-carte esp-connexion-carte" onSubmit={soumettre}>
                <h1>Espace Masseuse</h1>

                {params.get('expire') && etape === 'MOT_DE_PASSE' && <p className="esp-message">Votre session a expiré : reconnectez-vous.</p>}

                {etape === 'MOT_DE_PASSE' && (
                    <>
                        <label className="esp-champ">
                            <span>E-mail</span>
                            <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
                        </label>
                        <label className="esp-champ">
                            <span>Mot de passe</span>
                            <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                        </label>
                    </>
                )}

                {etape === 'CODE_2FA' && (
                    <>
                        <p className="esp-texte">
                            Ouvrez votre application d'authentification et saisissez le code à 6 chiffres affiché pour <strong>{email}</strong>. Pas de
                            panique si le code change pendant la saisie : il reste accepté environ 1 min 30.
                        </p>
                        <ChampCode code={code} setCode={setCode} />
                    </>
                )}

                {etape === 'ACTIVATION_2FA' && (
                    <>
                        <p className="esp-texte">
                            <strong>Première connexion : activez la double authentification.</strong> Elle protège l'accès aux données des clients, même si le mot de passe
                            venait à fuiter.
                        </p>
                        <ol className="esp-etapes">
                            <li>
                                Installez une application d'authentification sur votre téléphone : <em>Google Authenticator</em> ou <em>Microsoft Authenticator</em>
                                (gratuites).
                            </li>
                            <li>Dans l'application, ajoutez un compte en scannant ce QR code :</li>
                        </ol>
                        {activation ? (
                            <div className="esp-qr">
                                <img src={activation.qrCode} alt="QR code à scanner avec l'application d'authentification" width={200} height={200} />
                                <details>
                                    <summary>Impossible de scanner ? Saisir la clé à la main</summary>
                                    <code className="esp-secret">{activation.secret.replace(/(.{4})/g, '$1 ').trim()}</code>
                                </details>
                            </div>
                        ) : (
                            <p className="esp-message">Génération du QR code…</p>
                        )}
                        <ol className="esp-etapes" start={3}>
                            <li>Saisissez le code à 6 chiffres affiché par l'application :</li>
                        </ol>
                        <ChampCode code={code} setCode={setCode} />
                    </>
                )}

                {etape !== 'MOT_DE_PASSE' && (
                    <label className="esp-case esp-case-bloc">
                        <input type="checkbox" checked={memoriser} onChange={(e) => setMemoriser(e.target.checked)} />
                        <span>
                            Faire confiance à cet appareil pendant 30 jours
                            <small>Le mot de passe restera demandé, mais plus le code. À ne pas cocher sur un ordinateur partagé.</small>
                        </span>
                    </label>
                )}

                {erreur && <p className="esp-message esp-message-erreur">{erreur}</p>}

                <button type="submit" className="esp-btn esp-btn-principal esp-btn-large" disabled={envoi || (etape !== 'MOT_DE_PASSE' && code.length !== 6)}>
                    {envoi ? 'Vérification…' : etape === 'MOT_DE_PASSE' ? 'Continuer' : etape === 'CODE_2FA' ? 'Se connecter' : 'Activer et se connecter'}
                </button>
                {etape !== 'MOT_DE_PASSE' && (
                    <button type="button" className="esp-btn esp-btn-discret esp-btn-large" onClick={recommencer}>
                        ← Retour
                    </button>
                )}
            </form>
        </main>
    );
}

function ChampCode({ code, setCode }: { code: string; setCode: (c: string) => void }) {
    return (
        <label className="esp-champ">
            <span>Code de vérification</span>
            <input
                className="esp-input-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="123456"
                autoFocus
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
        </label>
    );
}

export default Log;
