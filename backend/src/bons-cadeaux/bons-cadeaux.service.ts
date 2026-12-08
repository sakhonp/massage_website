import { Injectable } from '@nestjs/common';
import { BonCadeau, StatutBonCadeau, StatutUtilisationBon } from '@prisma/client';
import { normaliserCodeCadeau } from '../common/codes';
import { lockBonCadeau, PrismaService, Tx } from '../prisma/prisma.service';

type Db = PrismaService | Tx;

export type ResultatVerification =
  | { valide: true; bon: BonCadeau; soldeDisponibleCents: number; montantUtilisableCents: number }
  | { valide: false; raison: 'INVALIDE' | 'EXPIRE' | 'SOLDE_EPUISE' };

/**
 * Gestion du solde des bons cadeaux.
 *
 * Anti double dépense : quand une réservation utilise un bon, le montant est
 * "mis de côté" (UtilisationBon RESERVEE) sous verrou de la ligne du bon.
 * Solde disponible = solde - montants mis de côté. Le solde n'est réellement
 * débité (DEBITEE) qu'à la confirmation du paiement.
 */
@Injectable()
export class BonsCadeauxService {
  async soldeDisponible(db: Db, bon: BonCadeau): Promise<number> {
    const agg = await db.utilisationBon.aggregate({
      where: { bonCadeauId: bon.id, statut: StatutUtilisationBon.RESERVEE },
      _sum: { montantCents: true },
    });
    return bon.soldeCents - (agg._sum.montantCents ?? 0);
  }

  /** Vérification (lecture seule, ou sous verrou si `verrouiller`). */
  async verifier(db: Db, saisie: string, montantAPayerCents: number, now = new Date(), verrouiller = false): Promise<ResultatVerification> {
    const code = normaliserCodeCadeau(saisie);
    if (code.length !== 14) return { valide: false, raison: 'INVALIDE' };

    let bon = await db.bonCadeau.findUnique({ where: { code } });
    if (!bon || bon.statut !== StatutBonCadeau.PAYE) return { valide: false, raison: 'INVALIDE' };

    if (verrouiller) {
      await lockBonCadeau(db as Tx, bon.id);
      bon = (await db.bonCadeau.findUnique({ where: { id: bon.id } }))!;
    }

    if (!bon.dateExpiration || bon.dateExpiration <= now) return { valide: false, raison: 'EXPIRE' };
    const dispo = await this.soldeDisponible(db, bon);
    if (dispo <= 0) return { valide: false, raison: 'SOLDE_EPUISE' };

    return {
      valide: true,
      bon,
      soldeDisponibleCents: dispo,
      montantUtilisableCents: Math.min(dispo, montantAPayerCents),
    };
  }

  /** Met de côté un montant pour une réservation (dans la transaction de réservation). */
  async reserver(tx: Tx, bonId: string, reservationId: string, montantCents: number) {
    await tx.utilisationBon.create({
      data: { bonCadeauId: bonId, reservationId, montantCents, statut: StatutUtilisationBon.RESERVEE },
    });
  }

  /**
   * Paiement confirmé : débite réellement les montants mis de côté.
   * Verrouille chaque bon ; refuse si le solde est devenu insuffisant (ne doit
   * pas arriver grâce aux mises de côté, mais on ne fait pas confiance).
   */
  async debiter(tx: Tx, reservationId: string, now = new Date()): Promise<number> {
    const utilisations = await tx.utilisationBon.findMany({
      where: { reservationId, statut: StatutUtilisationBon.RESERVEE },
    });
    let total = 0;
    for (const u of utilisations) {
      await lockBonCadeau(tx, u.bonCadeauId);
      const res = await tx.bonCadeau.updateMany({
        where: { id: u.bonCadeauId, soldeCents: { gte: u.montantCents } },
        data: { soldeCents: { decrement: u.montantCents } },
      });
      if (res.count !== 1) throw new Error(`Solde insuffisant sur le bon ${u.bonCadeauId}`);
      await tx.utilisationBon.update({
        where: { id: u.id },
        data: { statut: StatutUtilisationBon.DEBITEE, debiteLe: now },
      });
      total += u.montantCents;
    }
    return total;
  }

  /** Réservation annulée/expirée avant paiement : rend les montants disponibles. */
  async liberer(tx: Tx, reservationId: string, now = new Date()) {
    await tx.utilisationBon.updateMany({
      where: { reservationId, statut: StatutUtilisationBon.RESERVEE },
      data: { statut: StatutUtilisationBon.LIBEREE, libereLe: now },
    });
  }
}
