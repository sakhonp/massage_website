import { Inject, Injectable } from '@nestjs/common';
import { StatutReservation } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';
import { euros } from '../common/money';
import { PrismaService } from '../prisma/prisma.service';
import { EvenementIcs, genererIcs } from './ics';

const JOURS_PASSES = 60;
const JOURS_FUTURS = 400;

/**
 * Flux agenda de la praticienne : une URL secrète (.ics) à laquelle son agenda
 * (Google, iPhone, Outlook) s'abonne. Lecture seule : les rendez-vous se gèrent
 * toujours dans l'espace praticien. Régénérer le jeton coupe l'ancienne URL.
 */
@Injectable()
export class AgendaService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async jetonActuel(): Promise<string | null> {
    const cabinet = await this.prisma.cabinet.findUnique({ where: { id: 1 } });
    return cabinet?.agendaJeton ?? null;
  }

  async regenerer(): Promise<string> {
    const agendaJeton = randomBytes(32).toString('base64url');
    await this.prisma.cabinet.upsert({
      where: { id: 1 },
      update: { agendaJeton },
      create: { id: 1, nom: this.config.cabinetNom, timezone: this.config.cabinetTimezone, agendaJeton },
    });
    return agendaJeton;
  }

  async desactiver(): Promise<void> {
    await this.prisma.cabinet.updateMany({ where: { id: 1 }, data: { agendaJeton: null } });
  }

  /** Renvoie le calendrier, ou null si le jeton est inconnu (flux désactivé ou URL révoquée). */
  async flux(jeton: string, maintenant = new Date()): Promise<string | null> {
    if (!jeton || jeton.length < 20) return null;
    const cabinet = await this.prisma.cabinet.findUnique({ where: { agendaJeton: jeton } });
    if (!cabinet) return null;

    const du = new Date(maintenant.getTime() - JOURS_PASSES * 86_400_000);
    const au = new Date(maintenant.getTime() + JOURS_FUTURS * 86_400_000);
    const [reservations, blocages] = await Promise.all([
      this.prisma.reservation.findMany({
        where: { statut: { not: StatutReservation.ANNULEE }, debut: { gte: du, lt: au } },
        include: { client: { select: { email: true } } },
        orderBy: { debut: 'asc' },
      }),
      this.prisma.creneauBloque.findMany({ where: { fin: { gt: du }, debut: { lt: au } }, orderBy: { debut: 'asc' } }),
    ]);

    const domaine = 'sayfon-thai-massage';
    const evenements: EvenementIcs[] = reservations.map((r) => {
      const reglement =
        r.statut === StatutReservation.PAYE
          ? 'Réglé'
          : r.minutesAbonnement > 0
            ? `Abonnement : ${r.minutesAbonnement} min (à valider après la séance pour les déduire)`
            : `À encaisser sur place : ${euros(r.resteAPayerCents)}` + (r.montantBonCents > 0 ? ` (bon cadeau : ${euros(r.montantBonCents)})` : '');
      return {
        uid: `${r.reference}@${domaine}`,
        debut: r.debut,
        fin: r.fin,
        titre: `${r.soinNom} – ${r.contactNom}`,
        description: [
          `Réf. ${r.reference}`,
          `Tél. ${r.contactTelephone}`,
          `Email : ${r.client.email}`,
          `Durée : ${r.dureeSoinMinutes} min (+ ${r.battementMinutes} min de battement)`,
          reglement,
        ].join('\n'),
        lieu: this.config.cabinetAdresse || undefined,
        modifieLe: r.updatedAt,
      };
    });
    for (const b of blocages) {
      evenements.push({
        uid: `blocage-${b.id}@${domaine}`,
        debut: b.debut,
        fin: b.fin,
        titre: `Indisponible${b.motif ? ` – ${b.motif}` : ''}`,
        modifieLe: b.createdAt,
      });
    }
    evenements.sort((a, b) => a.debut.getTime() - b.debut.getTime());
    return genererIcs(`${this.config.cabinetNom} – Rendez-vous`, this.config.cabinetTimezone, evenements, maintenant);
  }
}
