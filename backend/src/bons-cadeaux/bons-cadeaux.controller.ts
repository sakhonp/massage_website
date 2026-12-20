import { BadRequestException, Body, Controller, Get, HttpCode, Inject, Injectable, Logger, NotFoundException, Post, Query, ServiceUnavailableException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import { Equals, IsEmail, IsInt, IsOptional, IsString, Length, MaxLength, Min } from 'class-validator';
import { StatutBonCadeau } from '@prisma/client';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';
import { genererReferenceAchatBon } from '../common/codes';
import { addMinutes } from '../common/time';
import { StripeService } from '../paiements/stripe.service';
import { WebhookService } from '../paiements/webhook.service';
import { PrismaService } from '../prisma/prisma.service';
import { StatutPaiementQuery } from '../reservations/dto';
import { BonsCadeauxService } from './bons-cadeaux.service';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const lower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

export class AcheterBonDto {
  @IsInt()
  @Min(1)
  montantCents: number;

  @Transform(trim) @IsString() @Length(2, 100)
  acheteurNom: string;

  @Transform(lower) @IsEmail() @MaxLength(191)
  acheteurEmail: string;

  @Transform(trim) @IsString() @Length(2, 100)
  destinataireNom: string;

  /** Adresse qui recevra le bon (celle du destinataire, ou celle de l'acheteur). */
  @Transform(lower) @IsEmail() @MaxLength(191)
  destinataireEmail: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(500)
  message?: string;

  @Equals(true, { message: 'Les CGV doivent être acceptées' })
  acceptCgv: boolean;
}

export class VerifierBonDto {
  @Transform(trim) @IsString() @MaxLength(32)
  code: string;

  @IsInt() @Min(1)
  soinId: number;
}

@Injectable()
export class AchatBonService {
  private readonly logger = new Logger(AchatBonService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async acheter(dto: AcheterBonDto) {
    const { bonCadeauMinCents: min, bonCadeauMaxCents: max } = this.config;
    if (dto.montantCents < min || dto.montantCents > max || dto.montantCents % 100 !== 0) {
      throw new BadRequestException(`Montant entre ${min / 100} € et ${max / 100} €, en euros entiers`);
    }
    let referenceAchat = genererReferenceAchatBon();
    for (let i = 0; i < 5 && (await this.prisma.bonCadeau.findUnique({ where: { referenceAchat } })); i++) {
      referenceAchat = genererReferenceAchatBon();
    }
    // Aucun code n'est généré ici : il n'existe qu'après confirmation du paiement.
    const bon = await this.prisma.bonCadeau.create({
      data: {
        referenceAchat,
        montantInitialCents: dto.montantCents,
        soldeCents: dto.montantCents,
        message: dto.message || null,
        acheteurNom: dto.acheteurNom,
        acheteurEmail: dto.acheteurEmail,
        destinataireNom: dto.destinataireNom,
        destinataireEmail: dto.destinataireEmail,
      },
    });
    try {
      const session = await this.stripe.creerCheckout({
        type: 'bon_cadeau',
        id: bon.id,
        reference: referenceAchat,
        libelle: `Bon cadeau ${dto.montantCents / 100} €`,
        montantCents: dto.montantCents,
        email: dto.acheteurEmail,
        expireLe: addMinutes(new Date(), this.config.paiementEnLigneTimeoutMinutes),
        retourPath: `/bon-cadeau/paiement?ref=${referenceAchat}`,
      });
      await this.prisma.bonCadeau.update({ where: { id: bon.id }, data: { stripeSessionId: session.id } });
      return { referenceAchat, statut: bon.statut, checkoutUrl: session.url };
    } catch (e) {
      this.logger.error(`Stripe indisponible pour ${referenceAchat} : ${(e as Error).message}`);
      await this.prisma.bonCadeau.update({ where: { id: bon.id }, data: { statut: StatutBonCadeau.ANNULE } });
      throw new BadRequestException('Le paiement en ligne est momentanément indisponible, réessayez plus tard.');
    }
  }
}

@Controller('bons-cadeaux')
export class BonsCadeauxController {
  constructor(
    private readonly achat: AchatBonService,
    private readonly bons: BonsCadeauxService,
    private readonly prisma: PrismaService,
    private readonly webhooks: WebhookService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Post()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  acheter(@Body() dto: AcheterBonDto) {
    // Vente en ligne suspendue tant que BONS_CADEAUX_EN_LIGNE n'est pas à true.
    if (!this.config.bonsCadeauxEnLigne) {
      throw new ServiceUnavailableException("L'achat de bons cadeaux en ligne est momentanément suspendu : ils sont en vente au salon.");
    }
    return this.achat.acheter(dto);
  }

  /** Vérification en temps réel pendant la réservation. Limité : les codes valent de l'argent. */
  @Post('verifier')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async verifier(@Body() dto: VerifierBonDto) {
    const soin = await this.prisma.soin.findFirst({ where: { id: dto.soinId, actif: true } });
    if (!soin) throw new NotFoundException('Soin introuvable');
    const v = await this.bons.verifier(this.prisma, dto.code, soin.prixTTCCents);
    if (!v.valide) return { valide: false, raison: v.raison };
    return {
      valide: true,
      soldeDisponibleCents: v.soldeDisponibleCents,
      montantUtilisableCents: v.montantUtilisableCents,
      resteAPayerCents: soin.prixTTCCents - v.montantUtilisableCents,
      dateExpiration: v.bon.dateExpiration?.toISOString(),
    };
  }

  /** Statut après retour de Stripe. Le code n'est jamais renvoyé ici (envoyé par email). */
  @Get('statut-paiement')
  async statut(@Query() q: StatutPaiementQuery) {
    let bon = await this.prisma.bonCadeau.findUnique({ where: { stripeSessionId: q.session_id } });
    if (!bon) throw new NotFoundException('Paiement introuvable');
    if (bon.statut === StatutBonCadeau.EN_ATTENTE) {
      // Webhook pas encore reçu : on demande directement à Stripe.
      await this.webhooks.synchroniserSession(q.session_id);
      bon = (await this.prisma.bonCadeau.findUnique({ where: { id: bon.id } }))!;
    }
    return { referenceAchat: bon.referenceAchat, statut: bon.statut };
  }
}
