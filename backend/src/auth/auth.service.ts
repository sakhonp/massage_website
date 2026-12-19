import { BadRequestException, Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Admin } from '@prisma/client';
import * as argon2 from 'argon2';
import QRCode from 'qrcode';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';
import { OutboxService } from '../emails/outbox.service';
import { PrismaService } from '../prisma/prisma.service';
import { AUD_ADMIN, AUD_ADMIN_2FA, AUD_ADMIN_ACTIVATION, AUD_ADMIN_APPAREIL } from './guards';
import { ContexteRequete, JournalService } from './journal.service';
import { chiffrer, dechiffrer, genererSecret, urlOtpauth, verifierCode } from './totp';

export const MAX_ECHECS = 5;
export const DUREE_VERROU_MINUTES = 15;
export const DUREE_APPAREIL_CONFIANCE = '30d';

// Hash factice : la vérification prend le même temps que l'email existe ou non
// (sinon le temps de réponse révèle quels emails ont un compte admin).
let hashFactice: Promise<string> | undefined;
const getHashFactice = () => (hashFactice ??= argon2.hash('mot-de-passe-factice', { type: argon2.argon2id }));

export type ResultatConnexion =
  | { etape: 'CONNECTE'; accessToken: string; expiresIn: string; jetonAppareil?: string }
  | { etape: 'CODE_2FA'; jeton: string }
  | { etape: 'ACTIVATION_2FA'; jeton: string };

const MESSAGE_ECHEC = 'Identifiants incorrects';

/**
 * Connexion à l'espace praticien, en deux étapes :
 * 1. email + mot de passe ;
 * 2. code de l'application d'authentification (2FA). À la première connexion,
 *    l'activation de la 2FA est obligatoire avant d'accéder à l'espace.
 *
 * Protections : verrouillage après MAX_ECHECS échecs (mot de passe ou code),
 * email d'alerte, alerte lors d'une connexion depuis une nouvelle adresse IP,
 * journal de toutes les tentatives.
 *
 * « Faire confiance à cet appareil » : après un code 2FA valide, l'appareil reçoit
 * un jeton signé (30 jours) qui dispense du code, jamais du mot de passe. Le jeton
 * porte la `confianceVersion` du compte : changer le mot de passe ou réinitialiser
 * la 2FA (CLI `npm run admin`) l'incrémente et révoque tous les appareils.
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly outbox: OutboxService,
    private readonly journal: JournalService,
  ) {}

  private get cleTotp() {
    return this.config.totpEncryptionKey;
  }

  // ─── Étape 1 : mot de passe ─────────────────────────────────────────────

  async connexion(email: string, password: string, ctx: ContexteRequete, jetonAppareil?: string): Promise<ResultatConnexion> {
    const admin = await this.prisma.admin.findUnique({ where: { email } });
    const ok = await argon2.verify(admin?.passwordHash ?? (await getHashFactice()), password).catch(() => false);

    if (!admin) {
      await this.tracer(null, email, ctx, false, 'COMPTE_INCONNU');
      throw new UnauthorizedException(MESSAGE_ECHEC);
    }
    this.verifierVerrou(admin);
    if (!ok) {
      await this.echec(admin, ctx, 'MOT_DE_PASSE');
      throw new UnauthorizedException(MESSAGE_ECHEC);
    }

    // Sans ADMIN_2FA_OBLIGATOIRE=true : connexion par mot de passe seul, même si une
    // application d'authentification avait été activée auparavant sur le compte.
    if (this.config.admin2faObligatoire) {
      if (admin.totpActif) {
        if (jetonAppareil && (await this.appareilDeConfiance(admin, jetonAppareil))) {
          return this.reussite(admin, ctx, 'APPAREIL_DE_CONFIANCE');
        }
        return { etape: 'CODE_2FA', jeton: await this.signer(admin.id, AUD_ADMIN_2FA, '5m') };
      }
      await this.tracer(admin.id, email, ctx, true, 'MOT_DE_PASSE_OK_ACTIVATION_2FA');
      return { etape: 'ACTIVATION_2FA', jeton: await this.signer(admin.id, AUD_ADMIN_ACTIVATION, '15m') };
    }
    return this.reussite(admin, ctx);
  }

  // ─── Étape 2 : code 2FA ─────────────────────────────────────────────────

  async validerCode(jeton: string, code: string, ctx: ContexteRequete, memoriser = false): Promise<ResultatConnexion> {
    const admin = await this.adminDepuisJeton(jeton, AUD_ADMIN_2FA);
    this.verifierVerrou(admin);
    if (!admin.totpActif || !admin.totpSecret) throw new UnauthorizedException('Double authentification non activée');

    const pas = verifierCode(dechiffrer(admin.totpSecret, this.cleTotp), code, { dernierPas: admin.totpDernierPas });
    if (pas === null) {
      await this.echec(admin, ctx, 'CODE_2FA');
      throw new UnauthorizedException('Code incorrect ou expiré');
    }
    await this.prisma.admin.update({ where: { id: admin.id }, data: { totpDernierPas: pas } });
    return this.avecAppareil(await this.reussite(admin, ctx), admin, memoriser, ctx);
  }

  // ─── Activation de la 2FA (première connexion) ───────────────────────────

  async initierActivation(jeton: string) {
    const admin = await this.adminDepuisJeton(jeton, AUD_ADMIN_ACTIVATION);
    if (admin.totpActif) throw new BadRequestException('Double authentification déjà active');
    const secret = genererSecret();
    await this.prisma.admin.update({ where: { id: admin.id }, data: { totpSecretEnAttente: chiffrer(secret, this.cleTotp) } });
    const otpauthUrl = urlOtpauth(secret, admin.email, this.config.cabinetNom);
    return {
      secret, // pour saisie manuelle si le QR code ne peut pas être scanné
      otpauthUrl,
      qrCode: await QRCode.toDataURL(otpauthUrl, { margin: 1, width: 240, color: { dark: '#2c4d63', light: '#ffffff' } }),
    };
  }

  async confirmerActivation(jeton: string, code: string, ctx: ContexteRequete, memoriser = false): Promise<ResultatConnexion> {
    const admin = await this.adminDepuisJeton(jeton, AUD_ADMIN_ACTIVATION);
    this.verifierVerrou(admin);
    if (!admin.totpSecretEnAttente) throw new BadRequestException("Recommencez l'activation");
    const secret = dechiffrer(admin.totpSecretEnAttente, this.cleTotp);
    const pas = verifierCode(secret, code);
    if (pas === null) {
      await this.echec(admin, ctx, 'CODE_ACTIVATION_2FA');
      throw new UnauthorizedException('Code incorrect : vérifiez l’heure de votre téléphone et réessayez');
    }
    const maj = await this.prisma.admin.update({
      where: { id: admin.id },
      data: { totpSecret: admin.totpSecretEnAttente, totpSecretEnAttente: null, totpActif: true, totpDernierPas: pas },
    });
    await this.journal.ajouter({ adminId: admin.id, action: 'ACTIVATION_2FA', ctx });
    return this.avecAppareil(await this.reussite(maj, ctx), maj, memoriser, ctx);
  }

  // ─── Interne ────────────────────────────────────────────────────────────

  private async appareilDeConfiance(admin: Admin, jeton: string): Promise<boolean> {
    try {
      const p = await this.jwt.verifyAsync<{ sub: string; v: number }>(jeton, {
        secret: this.config.jwtAdminSecret,
        audience: AUD_ADMIN_APPAREIL,
      });
      return p.sub === admin.id && p.v === admin.confianceVersion;
    } catch {
      return false; // expiré, falsifié ou d'un autre compte : le code 2FA sera demandé
    }
  }

  private async avecAppareil(res: ResultatConnexion, admin: Admin, memoriser: boolean, ctx: ContexteRequete): Promise<ResultatConnexion> {
    if (!memoriser || res.etape !== 'CONNECTE') return res;
    const jetonAppareil = await this.jwt.signAsync(
      { sub: admin.id, v: admin.confianceVersion },
      { secret: this.config.jwtAdminSecret, audience: AUD_ADMIN_APPAREIL, expiresIn: DUREE_APPAREIL_CONFIANCE },
    );
    await this.journal.ajouter({ adminId: admin.id, action: 'APPAREIL_DE_CONFIANCE', ctx });
    return { ...res, jetonAppareil };
  }

  private async signer(sub: string, audience: string, expiresIn: string) {
    return this.jwt.signAsync({ sub }, { secret: this.config.jwtAdminSecret, audience, expiresIn: expiresIn as never });
  }

  private async adminDepuisJeton(jeton: string, audience: string): Promise<Admin> {
    let sub: string;
    try {
      sub = (await this.jwt.verifyAsync<{ sub: string }>(jeton, { secret: this.config.jwtAdminSecret, audience })).sub;
    } catch {
      throw new UnauthorizedException('Étape expirée : reconnectez-vous');
    }
    const admin = await this.prisma.admin.findUnique({ where: { id: sub } });
    if (!admin) throw new UnauthorizedException('Étape expirée : reconnectez-vous');
    return admin;
  }

  private verifierVerrou(admin: Admin) {
    if (admin.verrouilleJusqua && admin.verrouilleJusqua > new Date()) {
      const minutes = Math.ceil((admin.verrouilleJusqua.getTime() - Date.now()) / 60_000);
      throw new UnauthorizedException(`Trop de tentatives échouées : réessayez dans ${minutes} minute${minutes > 1 ? 's' : ''}.`);
    }
  }

  private async echec(admin: Admin, ctx: ContexteRequete, motif: string) {
    await this.tracer(admin.id, admin.email, ctx, false, motif);
    const echecs = admin.echecsConnexion + 1;
    const verrouiller = echecs >= MAX_ECHECS;
    await this.prisma.admin.update({
      where: { id: admin.id },
      data: verrouiller
        ? { echecsConnexion: 0, verrouilleJusqua: new Date(Date.now() + DUREE_VERROU_MINUTES * 60_000) }
        : { echecsConnexion: echecs },
    });
    if (verrouiller) {
      this.logger.warn(`Compte admin ${admin.email} verrouillé après ${MAX_ECHECS} échecs (IP ${ctx.ip})`);
      await this.alerter(admin, 'ALERTE_SECURITE', ctx);
    }
  }

  private async reussite(admin: Admin, ctx: ContexteRequete, motif: 'OK' | 'APPAREIL_DE_CONFIANCE' = 'OK'): Promise<ResultatConnexion> {
    // Nouvelle adresse IP pour ce compte (hors toute première connexion) → email d'alerte.
    const [dejaVue, anterieures] = await Promise.all([
      this.prisma.connexionAdmin.count({ where: { adminId: admin.id, succes: true, ip: ctx.ip, motif: { in: ['OK', 'APPAREIL_DE_CONFIANCE'] } } }),
      this.prisma.connexionAdmin.count({ where: { adminId: admin.id, succes: true, motif: { in: ['OK', 'APPAREIL_DE_CONFIANCE'] } } }),
    ]);
    await this.prisma.admin.update({ where: { id: admin.id }, data: { echecsConnexion: 0, verrouilleJusqua: null } });
    await this.tracer(admin.id, admin.email, ctx, true, motif);
    if (anterieures > 0 && dejaVue === 0) await this.alerter(admin, 'ALERTE_CONNEXION', ctx);

    return {
      etape: 'CONNECTE',
      accessToken: await this.signer(admin.id, AUD_ADMIN, this.config.jwtAdminExpiresIn),
      expiresIn: this.config.jwtAdminExpiresIn,
    };
  }

  private async alerter(admin: Admin, type: 'ALERTE_SECURITE' | 'ALERTE_CONNEXION', ctx: ContexteRequete) {
    const destinataires = new Set([admin.email, this.config.cabinetEmail].filter(Boolean));
    await this.prisma.$transaction(async (tx) => {
      for (const d of destinataires) {
        await this.outbox.enqueue(tx, type, d, { ip: ctx.ip, userAgent: ctx.userAgent, compte: admin.email, date: new Date().toISOString() });
      }
    });
  }

  private tracer(adminId: string | null, email: string, ctx: ContexteRequete, succes: boolean, motif: string) {
    return this.prisma.connexionAdmin.create({
      data: { adminId, email: email.slice(0, 191), ip: ctx.ip, userAgent: ctx.userAgent?.slice(0, 400), succes, motif },
    });
  }
}
