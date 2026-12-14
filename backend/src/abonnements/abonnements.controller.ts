import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import { Equals, IsBoolean, IsEmail, IsEnum, IsInt, IsOptional, IsString, Length, Matches, MaxLength, Min } from 'class-validator';
import { StatutAbonnement } from '@prisma/client';
import { AdminGuard, AdminId, Ctx } from '../auth/guards';
import { JournalService } from '../auth/journal.service';
import type { ContexteRequete } from '../auth/journal.service';
import { PrismaService } from '../prisma/prisma.service';
import { AbonnementsService, minutesReservees } from './abonnements.service';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const lower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);
const REF = /^ABO-[A-Z0-9]{6}$/;

class SouscrireDto {
  @IsInt() @Min(1) formuleId: number;
  @Transform(trim) @IsString() @Length(2, 100) nom: string;
  @Transform(lower) @IsEmail() @MaxLength(191) email: string;
  @Transform(trim) @Matches(/^\+?[0-9 .()-]{8,20}$/, { message: 'numéro de téléphone invalide' }) telephone: string;
  @IsOptional() @IsBoolean() newsletterOptIn?: boolean;
  @Equals(true, { message: 'Les CGV doivent être acceptées' }) acceptCgv: boolean;
}

class VerifierAbonnementDto {
  @Transform(upper) @Matches(REF, { message: "référence d'abonnement invalide (format ABO-XXXXXX)" }) reference: string;
  @Transform(lower) @IsEmail() @MaxLength(191) email: string;
  /** Optionnel : vérifie que le solde couvre ce soin. */
  @IsOptional() @IsInt() @Min(1) soinId?: number;
}

class ListeQuery {
  @IsOptional() @IsEnum(StatutAbonnement) statut?: StatutAbonnement;
  @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(1) page?: number;
}

function ref(r: string): string {
  if (!REF.test(r)) throw new BadRequestException('Référence invalide');
  return r;
}

@Controller('abonnements')
export class AbonnementsController {
  constructor(private readonly service: AbonnementsService, private readonly prisma: PrismaService) {}

  @Get('formules')
  async formules() {
    return (await this.service.formules()).map((f) => ({ id: f.id, slug: f.slug, nom: f.nom, minutes: f.minutes, prixTTCCents: f.prixTTCCents, validiteMois: f.validiteMois }));
  }

  /** Demande d'abonnement : à régler au salon, activé par le praticien à l'encaissement. */
  @Post()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async souscrire(@Body() dto: SouscrireDto) {
    const a = await this.service.souscrire(dto);
    return { reference: a.reference, statut: a.statut, formule: a.formuleNom, minutesTotal: a.minutesTotal, prixTTCCents: a.prixTTCCents };
  }

  /** Solde et validité (réservation, ou consultation par le client). */
  @Post('verifier')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async verifier(@Body() dto: VerifierAbonnementDto) {
    let minutesSoin: number | undefined;
    if (dto.soinId) {
      const soin = await this.prisma.soin.findFirst({ where: { id: dto.soinId, actif: true } });
      if (!soin) throw new BadRequestException('Soin introuvable');
      minutesSoin = soin.dureeMinutes;
    }
    const v = await this.service.verifier(this.prisma, { reference: dto.reference, email: dto.email, minutesSoin });
    if (!v.valide && v.raison === 'INVALIDE') return { valide: false, raison: 'INVALIDE' };
    const a = v.abonnement!;
    const reservees = await minutesReservees(this.prisma, a.id);
    return {
      valide: v.valide,
      raison: v.valide ? undefined : v.raison,
      formule: a.formuleNom,
      statut: a.statut,
      /** Minutes non encore déduites (séances effectuées déjà retirées). */
      minutesRestantes: a.minutesRestantes,
      /** Dont minutes mises de côté pour des séances à venir. */
      minutesReservees: reservees,
      /** Ce qui reste réservable. */
      minutesDisponibles: a.minutesRestantes - reservees,
      minutesTotal: a.minutesTotal,
      dateExpiration: a.dateExpiration?.toISOString() ?? null,
    };
  }
}

@Controller('admin/abonnements')
@UseGuards(AdminGuard)
export class AdminAbonnementsController {
  constructor(private readonly service: AbonnementsService, private readonly journal: JournalService) {}

  @Get()
  lister(@Query() q: ListeQuery) {
    return this.service.lister(q.statut, q.page ?? 1);
  }

  @Get(':reference')
  detail(@Param('reference') reference: string) {
    return this.service.detail(ref(reference));
  }

  @Post(':reference/valider-paiement')
  @HttpCode(200)
  async valider(@Param('reference') reference: string, @AdminId() adminId: string, @Ctx() ctx: ContexteRequete) {
    const a = await this.service.validerPaiement(ref(reference), adminId);
    await this.journal.ajouter({ adminId, action: 'ACTIVATION_ABONNEMENT', cible: reference, details: { montantCents: a.prixTTCCents }, ctx });
    return a;
  }

  @Post(':reference/annuler')
  @HttpCode(200)
  async annuler(@Param('reference') reference: string, @AdminId() adminId: string, @Ctx() ctx: ContexteRequete) {
    const r = await this.service.annuler(ref(reference));
    await this.journal.ajouter({ adminId, action: 'ANNULATION_ABONNEMENT', cible: reference, ctx });
    return r;
  }
}
