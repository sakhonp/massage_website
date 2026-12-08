import { Inject, Injectable } from '@nestjs/common';
import { DateTime } from 'luxon';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';
import { ventilerTTC } from '../common/money';
import { Tx } from '../prisma/prisma.service';

export interface DonneesFacture {
  paiementId: string;
  reservationId?: string;
  bonCadeauId?: string;
  abonnementId?: string;
  libelle: string;
  clientNom: string;
  clientEmail: string;
  prestationTTCCents: number;
  deductionBonCents: number;
  montantTTCCents: number;
  date?: Date;
}

export const MENTION_FRANCHISE = 'TVA non applicable, art. 293 B du CGI';

@Injectable()
export class FacturesService {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  /**
   * Crée une facture avec le numéro suivant de l'année (FAC-2026-0001…).
   * Doit être appelée dans la transaction qui confirme le paiement : si elle
   * échoue, le compteur n'avance pas (pas de trou), et le verrou sur la ligne
   * du compteur empêche deux confirmations simultanées d'obtenir le même numéro.
   */
  async creer(tx: Tx, d: DonneesFacture) {
    const date = d.date ?? new Date();
    const annee = DateTime.fromJSDate(date, { zone: this.config.cabinetTimezone }).year;

    // Crée le compteur de l'année s'il n'existe pas (sans écraser), puis le verrouille.
    await tx.$executeRaw`INSERT INTO CompteurFacture (annee, dernier) VALUES (${annee}, 0) ON DUPLICATE KEY UPDATE annee = annee`;
    const [compteur] = await tx.$queryRaw<Array<{ dernier: number }>>`SELECT dernier FROM CompteurFacture WHERE annee = ${annee} FOR UPDATE`;
    const sequence = Number(compteur.dernier) + 1;
    await tx.compteurFacture.update({ where: { annee }, data: { dernier: sequence } });

    const v = ventilerTTC(d.montantTTCCents, this.config.tvaTauxBps);
    return tx.facture.create({
      data: {
        numero: `FAC-${annee}-${String(sequence).padStart(4, '0')}`,
        annee,
        sequence,
        paiementId: d.paiementId,
        reservationId: d.reservationId,
        bonCadeauId: d.bonCadeauId,
        abonnementId: d.abonnementId,
        libelle: d.libelle,
        clientNom: d.clientNom,
        clientEmail: d.clientEmail,
        prestationTTCCents: d.prestationTTCCents,
        deductionBonCents: d.deductionBonCents,
        ...v,
        mentionTva: this.config.tvaMode === 'FRANCHISE' ? MENTION_FRANCHISE : null,
        createdAt: date,
      },
    });
  }
}
