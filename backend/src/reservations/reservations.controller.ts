import { Body, Controller, Get, HttpCode, Inject, Post, Query, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';
import { AUD_CLIENT, ClientReservationGuard, ReservationId } from '../auth/guards';
import { WebhookService } from '../paiements/webhook.service';
import { PlanningService } from '../planning/planning.service';
import { PrismaService } from '../prisma/prisma.service';
import { AccesReservationDto, CreerReservationDto, DateQuery, DeplacerReservationDto, DisponibilitesQuery, StatutPaiementQuery } from './dto';
import { ReservationsService, vueClient } from './reservations.service';

@Controller()
export class CatalogueController {
  constructor(private readonly prisma: PrismaService, private readonly planning: PlanningService) {}

  @Get('soins')
  async soins() {
    const soins = await this.prisma.soin.findMany({ where: { actif: true }, orderBy: [{ ordre: 'asc' }] });
    return soins.map((s) => ({ id: s.id, slug: s.slug, categorie: s.categorie, nom: s.nom, dureeMinutes: s.dureeMinutes, prixTTCCents: s.prixTTCCents, description: s.description }));
  }

  @Get('disponibilites')
  async disponibilites(@Query() q: DisponibilitesQuery) {
    const soin = await this.planning.getSoinActif(this.prisma, q.soinId);
    const creneaux = await this.planning.creneauxDisponibles(q.date, soin);
    // Uniquement des heures libres : aucune information sur les autres clients.
    return { date: q.date, soinId: soin.id, creneaux: creneaux.map((c) => ({ heure: c.heure, debut: c.debut.toISOString() })) };
  }
}

@Controller('reservations')
export class ReservationsController {
  constructor(
    private readonly service: ReservationsService,
    private readonly jwt: JwtService,
    private readonly planning: PlanningService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly webhooks: WebhookService,
  ) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  creer(@Body() dto: CreerReservationDto) {
    return this.service.creer(dto);
  }

  @Get('statut-paiement')
  async statutPaiement(@Query() q: StatutPaiementQuery) {
    const r = await this.service.statutParSession(q.session_id);
    if (r.statut !== 'EN_ATTENTE') return r;
    await this.webhooks.synchroniserSession(q.session_id);
    return this.service.statutParSession(q.session_id);
  }

  /** Échange référence + email contre un jeton d'accès court (30 min par défaut). */
  @Post('acces')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async acces(@Body() dto: AccesReservationDto) {
    const r = await this.service.verifierAcces(dto.reference, dto.email);
    const accessToken = await this.jwt.signAsync(
      { sub: r.id },
      { secret: this.config.jwtClientSecret, audience: AUD_CLIENT, expiresIn: this.config.jwtClientExpiresIn as never },
    );
    return { accessToken, reservation: vueClient(r, this.planning.zone) };
  }

  @Get('moi')
  @UseGuards(ClientReservationGuard)
  async moi(@ReservationId() id: string) {
    return vueClient(await this.service.getParId(id), this.planning.zone);
  }

  @Get('moi/disponibilites')
  @UseGuards(ClientReservationGuard)
  async disponibilitesDeplacement(@ReservationId() id: string, @Query() q: DateQuery) {
    return { date: q.date, creneaux: await this.service.creneauxPourDeplacement(id, q.date) };
  }

  @Post('moi/deplacer')
  @HttpCode(200)
  // Garde-fou anti-envois répétés : 3 déplacements par heure et par adresse IP.
  @Throttle({ default: { limit: 3, ttl: 3_600_000 } })
  @UseGuards(ClientReservationGuard)
  deplacer(@ReservationId() id: string, @Body() dto: DeplacerReservationDto) {
    return this.service.deplacer(id, dto);
  }

  @Post('moi/annuler')
  @HttpCode(200)
  @Throttle({ default: { limit: 3, ttl: 3_600_000 } })
  @UseGuards(ClientReservationGuard)
  annuler(@ReservationId() id: string) {
    return this.service.annulerParClient(id);
  }
}
