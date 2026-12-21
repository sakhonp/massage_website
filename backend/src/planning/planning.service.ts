import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Soin, StatutReservation } from '@prisma/client';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';
import { addMinutes, isoWeekday, localDayBounds, parseHeure, parseLocalDate } from '../common/time';
import { PrismaService, Tx } from '../prisma/prisma.service';
import { calculerCreneaux, CreneauCalcule, PeriodeOccupee } from './creneaux';
import { BATTEMENT_PASSAGE_MINUTES, estPassage } from './passage';

type Db = PrismaService | Tx;

/** Marge pour éviter les faux conflits aux bornes (calculs sur la veille/le lendemain). */
const MARGE_JOUR_MS = 24 * 3600_000;

@Injectable()
export class PlanningService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  get zone(): string {
    return this.config.cabinetTimezone;
  }

  /**
   * Filtre "réservation qui bloque la table" : non annulée, et si elle attend un
   * paiement en ligne, son délai de paiement n'est pas dépassé.
   */
  static filtreReservationActive(now: Date): Prisma.ReservationWhereInput {
    return {
      statut: { not: StatutReservation.ANNULEE },
      OR: [{ expireLe: null }, { expireLe: { gt: now } }],
    };
  }

  async getSoinActif(db: Db, soinId: number): Promise<Soin> {
    const soin = await db.soin.findFirst({ where: { id: soinId, actif: true } });
    if (!soin) throw new NotFoundException('Soin introuvable');
    return soin;
  }

  async getJour(db: Db, date: string) {
    const jour = isoWeekday(date, this.zone);
    const [plages, battement] = await Promise.all([
      db.plageOuverture.findMany({ where: { jourSemaine: jour } }),
      db.battementJour.findUnique({ where: { jourSemaine: jour } }),
    ]);
    return { jour, plages, battementMinutes: battement?.minutes ?? 0 };
  }

  async periodesOccupees(db: Db, start: Date, end: Date, now: Date, excludeReservationId?: string): Promise<PeriodeOccupee[]> {
    const [reservations, blocages] = await Promise.all([
      db.reservation.findMany({
        where: {
          AND: [
            PlanningService.filtreReservationActive(now),
            { debut: { lt: end }, finBlocage: { gt: start } },
            excludeReservationId ? { id: { not: excludeReservationId } } : {},
          ],
        },
        select: { debut: true, fin: true, finBlocage: true, soin: { select: { categorie: true } } },
      }),
      db.creneauBloque.findMany({
        where: { debut: { lt: end }, fin: { gt: start } },
        select: { debut: true, fin: true },
      }),
    ]);
    return [
      ...reservations.map((r) => ({ debut: r.debut, fin: r.finBlocage, finSoin: r.fin, passage: estPassage(r.soin) })),
      ...blocages.map((b) => ({ debut: b.debut, fin: b.fin })),
    ];
  }

  private bornes(now: Date) {
    return {
      notBefore: addMinutes(now, this.config.delaiMinReservationMinutes),
      notAfter: new Date(now.getTime() + this.config.horizonReservationJours * 24 * 3600_000),
    };
  }

  /** Créneaux disponibles pour une date et un soin (lecture publique). */
  async creneauxDisponibles(date: string, soin: Soin, opts: { excludeReservationId?: string; db?: Db; now?: Date } = {}): Promise<CreneauCalcule[]> {
    this.validerDate(date);
    const db = opts.db ?? this.prisma;
    const now = opts.now ?? new Date();
    const { plages, battementMinutes } = await this.getJour(db, date);
    if (plages.length === 0) return [];
    const { start, end } = localDayBounds(date, this.zone);
    const occupees = await this.periodesOccupees(
      db,
      new Date(start.getTime() - MARGE_JOUR_MS),
      new Date(end.getTime() + MARGE_JOUR_MS),
      now,
      opts.excludeReservationId,
    );
    const passage = estPassage(soin);
    return calculerCreneaux({
      date,
      zone: this.zone,
      plages,
      dureeSoinMinutes: soin.dureeMinutes,
      battementMinutes: passage ? BATTEMENT_PASSAGE_MINUTES : battementMinutes,
      passage,
      stepMinutes: this.config.slotStepMinutes,
      occupees,
      ...this.bornes(now),
    });
  }

  /**
   * À appeler DANS une transaction, APRÈS lockPlanning(tx).
   * Vérifie que le créneau demandé est réservable et renvoie la période à bloquer.
   * Le battement est celui du jour du NOUVEAU créneau.
   */
  async verifierCreneau(tx: Tx, args: { date: string; heure: string; soin: Soin; excludeReservationId?: string; now?: Date }) {
    let minutes: number;
    try {
      minutes = parseHeure(args.heure);
    } catch {
      throw new BadRequestException('Heure invalide');
    }
    const creneaux = await this.creneauxDisponibles(args.date, args.soin, {
      db: tx,
      excludeReservationId: args.excludeReservationId,
      now: args.now,
    });
    const { battementMinutes: battementJour } = await this.getJour(tx, args.date);
    const battementMinutes = estPassage(args.soin) ? BATTEMENT_PASSAGE_MINUTES : battementJour;
    const choisi = creneaux.find((c) => parseHeure(c.heure) === minutes);
    if (!choisi) {
      throw new ConflictException("Ce créneau n'est plus disponible");
    }
    return { ...choisi, battementMinutes };
  }

  validerDate(date: string) {
    try {
      parseLocalDate(date, this.zone);
    } catch {
      throw new BadRequestException('Date invalide (format attendu : AAAA-MM-JJ)');
    }
  }
}
