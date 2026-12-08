import { useState } from 'react';
import { euros } from '../api';
import { adminApi, dateCourte, useCharge } from './apiAdmin';
import { Chargement, Message, Pagination } from './composants';

interface Bon {
    id: string;
    referenceAchat: string;
    code: string | null;
    montantInitialCents: number;
    soldeCents: number;
    dateExpiration: string | null;
    acheteurNom: string;
    acheteurEmail: string;
    destinataireNom: string;
    destinataireEmail: string;
    statut: 'EN_ATTENTE' | 'PAYE' | 'ANNULE';
    payeLe: string | null;
    createdAt: string;
}

export function BonsCadeaux() {
    const [page, setPage] = useState(1);
    const { data, erreur } = useCharge(() => adminApi<{ total: number; items: Bon[] }>(`/bons-cadeaux?page=${page}`), String(page));
    const maintenant = new Date();

    return (
        <>
            <p className="esp-texte">Les bons sont payés en ligne. Le code n'est créé qu'une fois le paiement confirmé ; un client qui l'a perdu peut vous le redemander.</p>
            {erreur && <Message erreur>{erreur}</Message>}
            {!data && !erreur && <Chargement />}
            {data && data.items.length === 0 && <Message>Aucun bon cadeau.</Message>}
            {data?.items.map((b) => {
                const expire = b.dateExpiration && new Date(b.dateExpiration) < maintenant;
                const statut =
                    b.statut === 'EN_ATTENTE'
                        ? ['Paiement non finalisé', 'esp-badge-gris']
                        : expire
                          ? ['Expiré', 'esp-badge-gris']
                          : b.soldeCents === 0
                            ? ['Utilisé', 'esp-badge-gris']
                            : ['Valide', 'esp-badge-vert'];
                return (
                    <article key={b.id} className="esp-carte">
                        <div className="esp-rdv-ligne">
                            <strong>{euros(b.montantInitialCents)}</strong>
                            <span className={`esp-badge ${statut[1]}`}>{statut[0]}</span>
                            {b.code && <code className="esp-code">{b.code}</code>}
                        </div>
                        <div className="esp-detail">
                            De {b.acheteurNom} ({b.acheteurEmail}) pour {b.destinataireNom} ({b.destinataireEmail})
                        </div>
                        {b.statut === 'PAYE' && (
                            <div className="esp-detail">
                                Solde <strong>{euros(b.soldeCents)}</strong> · acheté le {b.payeLe ? dateCourte(b.payeLe) : '—'} · valable jusqu'au{' '}
                                {b.dateExpiration ? dateCourte(b.dateExpiration) : '—'}
                            </div>
                        )}
                        <span className="esp-ref">{b.referenceAchat}</span>
                    </article>
                );
            })}
            {data && <Pagination page={page} total={data.total} onPage={setPage} />}
        </>
    );
}

export default BonsCadeaux;
