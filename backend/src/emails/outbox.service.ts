import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';
import { Tx } from '../prisma/prisma.service';

export type TypeEmail =
  | 'RESERVATION_CONFIRMEE'
  | 'RESERVATION_DEPLACEE'
  | 'RESERVATION_ANNULEE'
  | 'BON_CADEAU_DESTINATAIRE'
  | 'ABONNEMENT_DEMANDE'
  | 'ABONNEMENT_ACTIVE'
  | 'FACTURE'
  | 'ALERTE_SECURITE'
  | 'ALERTE_CONNEXION'
  | 'PRATICIEN_RESERVATION'
  | 'PRATICIEN_ABONNEMENT';

export interface PayloadEmail {
  reservationId?: string;
  bonCadeauId?: string;
  abonnementId?: string;
  factureId?: string;
  /** Notifications praticien : NOUVELLE, DEPLACEE, ANNULEE */
  evenement?: string;
  /** Alertes de sécurité */
  ip?: string;
  userAgent?: string;
  compte?: string;
  date?: string;
}

/**
 * Écrit un email à envoyer DANS la transaction métier en cours.
 * Si la transaction échoue, l'email n'existe pas ; si elle réussit, l'envoi
 * est garanti (avec retries) par EmailSenderService.
 */
@Injectable()
export class OutboxService {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  /** Prévient le praticien (CABINET_EMAIL), si configuré. */
  async notifierPraticien(tx: Tx, type: 'PRATICIEN_RESERVATION' | 'PRATICIEN_ABONNEMENT', payload: PayloadEmail): Promise<void> {
    if (this.config.cabinetEmail) await this.enqueue(tx, type, this.config.cabinetEmail, payload);
  }

  async enqueue(tx: Tx, type: TypeEmail, destinataire: string, payload: PayloadEmail): Promise<void> {
    await tx.emailOutbox.create({ data: { type, destinataire, payload: payload as object } });
  }
}
