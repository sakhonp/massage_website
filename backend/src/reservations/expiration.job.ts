import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { AnnulePar, StatutReservation } from '@prisma/client';
import { ConfirmationService } from '../paiements/confirmation.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Annule les réservations en ligne dont le délai de paiement est dépassé
 * (filet de sécurité si le webhook checkout.session.expired n'arrive pas).
 * Le créneau est déjà considéré comme libre dès expireLe dépassé :
 * ce job sert à rendre les statuts et les montants de bons cohérents.
 */
@Injectable()
export class ExpirationJob {
  private readonly logger = new Logger(ExpirationJob.name);

  constructor(private readonly prisma: PrismaService, private readonly confirmation: ConfirmationService) {}

  @Interval(60_000)
  async executer(): Promise<number> {
    const now = new Date();
    const expirees = await this.prisma.reservation.findMany({
      where: { statut: StatutReservation.EN_ATTENTE, expireLe: { lte: now } },
      include: { client: true },
      take: 100,
    });
    let n = 0;
    for (const r of expirees) {
      try {
        const ok = await this.prisma.transaction((tx) => this.confirmation.annulerReservation(tx, r, AnnulePar.SYSTEME, now));
        if (ok) n++;
      } catch (e) {
        this.logger.error(`Expiration de ${r.reference} impossible : ${(e as Error).message}`);
      }
    }
    if (n > 0) this.logger.log(`${n} réservation(s) expirée(s) annulée(s)`);
    return n;
  }
}
