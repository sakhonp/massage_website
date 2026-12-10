import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsEnum, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { StatutBonCadeau } from '@prisma/client';
import type { Response } from 'express';
import { AuthService } from '../auth/auth.service';
import { AdminGuard, AdminId, Ctx } from '../auth/guards';
import type { ContexteRequete } from '../auth/journal.service';
import { JournalService } from '../auth/journal.service';
import { DATE_REGEX, HEURE_REGEX } from '../reservations/dto';
import { AdminService } from './admin.service';
import { VentesService } from './ventes.service';

class LoginDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  email: string;

  @IsString()
  @MaxLength(200)
  password: string;

  /** Jeton « appareil de confiance » mémorisé par le navigateur (dispense du code 2FA). */
  @IsOptional() @IsString() @MaxLength(2000)
  jetonAppareil?: string;
}

class CodeDto {
  @IsString() @MaxLength(2000) jeton: string;
  @Matches(/^\s*\d{3}\s?\d{3}\s*$/, { message: 'Le code comporte 6 chiffres' }) code: string;
  /** « Faire confiance à cet appareil pendant 30 jours ». */
  @IsOptional() @IsBoolean() memoriser?: boolean;
}

class JetonDto {
  @IsString() @MaxLength(2000) jeton: string;
}

class PeriodeQuery {
  @Matches(DATE_REGEX) du: string;
  @Matches(DATE_REGEX) au: string;
  @IsOptional() @Transform(({ value }) => value === 'true') @IsBoolean()
  inclureAnnulees?: boolean;
}

class BlocageDto {
  @Matches(DATE_REGEX) dateDebut: string;
  @Matches(HEURE_REGEX) heureDebut: string;
  @Matches(DATE_REGEX) dateFin: string;
  @Matches(HEURE_REGEX) heureFin: string;
  @IsOptional() @IsString() @MaxLength(255) motif?: string;
}

class PageQuery {
  @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(1)
  page?: number;
}

class FacturesQuery extends PageQuery {
  @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(2000) @Max(2100)
  annee?: number;
}

class BonsQuery extends PageQuery {
  @IsOptional() @IsEnum(StatutBonCadeau)
  statut?: StatutBonCadeau;
}

class ClientsQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(100)
  q?: string;
}

class VentesQuery {
  @Matches(DATE_REGEX) du: string;
  @Matches(DATE_REGEX) au: string;
}

const REF = /^RES-\d{6}$/;
function ref(r: string): string {
  if (!REF.test(r)) throw new BadRequestException('Référence invalide');
  return r;
}

/** Connexion en deux étapes : mot de passe, puis code 2FA (ou activation de la 2FA). */
@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  login(@Body() dto: LoginDto, @Ctx() ctx: ContexteRequete) {
    return this.auth.connexion(dto.email, dto.password, ctx, dto.jetonAppareil);
  }

  @Post('2fa')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  code(@Body() dto: CodeDto, @Ctx() ctx: ContexteRequete) {
    return this.auth.validerCode(dto.jeton, dto.code, ctx, dto.memoriser);
  }

  @Post('2fa/initier')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  initier(@Body() dto: JetonDto) {
    return this.auth.initierActivation(dto.jeton);
  }

  @Post('2fa/activer')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  activer(@Body() dto: CodeDto, @Ctx() ctx: ContexteRequete) {
    return this.auth.confirmerActivation(dto.jeton, dto.code, ctx, dto.memoriser);
  }
}

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly ventes: VentesService,
    private readonly journal: JournalService,
  ) {}

  @Get('moi')
  moi(@AdminId() adminId: string) {
    return this.admin.moi(adminId);
  }

  @Get('tableau-de-bord')
  tableauDeBord() {
    return this.admin.tableauDeBord();
  }

  @Get('planning')
  planning(@Query() q: PeriodeQuery) {
    return this.admin.planningPeriode(q.du, q.au, q.inclureAnnulees ?? false);
  }

  @Get('reservations/:reference')
  reservation(@Param('reference') reference: string) {
    return this.admin.detailReservation(ref(reference));
  }

  @Post('reservations/:reference/valider-paiement')
  @HttpCode(200)
  validerPaiement(@Param('reference') reference: string, @AdminId() adminId: string, @Ctx() ctx: ContexteRequete) {
    return this.admin.validerPaiementSurPlace(ref(reference), adminId, ctx);
  }

  @Post('reservations/:reference/annuler')
  @HttpCode(200)
  annuler(@Param('reference') reference: string, @AdminId() adminId: string, @Ctx() ctx: ContexteRequete) {
    return this.admin.annuler(ref(reference), adminId, ctx);
  }

  @Get('blocages')
  blocages(@Query() q: PeriodeQuery) {
    return this.admin.listerBlocages(q.du, q.au);
  }

  @Post('blocages')
  creerBlocage(@Body() dto: BlocageDto, @AdminId() adminId: string, @Ctx() ctx: ContexteRequete) {
    return this.admin.creerBlocage(adminId, dto, ctx);
  }

  @Delete('blocages/:id')
  supprimerBlocage(@Param('id', ParseUUIDPipe) id: string, @AdminId() adminId: string, @Ctx() ctx: ContexteRequete) {
    return this.admin.supprimerBlocage(id, adminId, ctx);
  }

  @Get('clients')
  clients(@Query() q: ClientsQuery) {
    return this.admin.clients(q.q, q.page ?? 1);
  }

  @Get('clients/:id')
  client(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.client(id);
  }

  @Get('ventes')
  listeVentes(@Query() q: VentesQuery) {
    return this.ventes.lignes(q.du, q.au);
  }

  @Get('ventes/export.xlsx')
  async exportExcel(@Query() q: VentesQuery, @Res() res: Response, @AdminId() adminId: string, @Ctx() ctx: ContexteRequete) {
    const fichier = await this.ventes.excel(q.du, q.au);
    await this.journal.ajouter({ adminId, action: 'EXPORT_VENTES_EXCEL', details: { du: q.du, au: q.au }, ctx });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="livre-des-recettes_${q.du}_${q.au}.xlsx"`);
    res.send(fichier);
  }

  @Get('ventes/export.pdf')
  async exportPdf(@Query() q: VentesQuery, @Res() res: Response, @AdminId() adminId: string, @Ctx() ctx: ContexteRequete) {
    const fichier = await this.ventes.pdf(q.du, q.au);
    await this.journal.ajouter({ adminId, action: 'EXPORT_VENTES_PDF', details: { du: q.du, au: q.au }, ctx });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="livre-des-recettes_${q.du}_${q.au}.pdf"`);
    res.send(fichier);
  }

  @Get('factures')
  factures(@Query() q: FacturesQuery) {
    return this.admin.factures(q.annee, q.page ?? 1);
  }

  @Get('factures/:id/pdf')
  async facturePdf(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const { numero, pdf } = await this.admin.facturePdf(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${numero}.pdf"`);
    res.send(pdf);
  }

  @Get('bons-cadeaux')
  bons(@Query() q: BonsQuery) {
    return this.admin.bonsCadeaux(q.statut, q.page ?? 1);
  }

  @Get('bons-cadeaux/:id')
  bon(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.bonCadeau(id);
  }

  @Get('journal/connexions')
  journalConnexions(@Query() q: PageQuery) {
    return this.admin.journalConnexions(q.page ?? 1);
  }

  @Get('journal/actions')
  journalActions(@Query() q: PageQuery) {
    return this.admin.journalActions(q.page ?? 1);
  }
}
