import { CanActivate, createParamDecorator, ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { APP_CONFIG } from '../config/env';
import type { AppConfig } from '../config/env';

/**
 * Deux types de jetons, signés avec DEUX secrets différents et une audience
 * différente : un jeton client ne peut jamais ouvrir une route admin.
 */
export const AUD_ADMIN = 'admin';
/** Jeton intermédiaire : mot de passe validé, code 2FA attendu (5 min). */
export const AUD_ADMIN_2FA = 'admin-2fa';
/** Jeton intermédiaire : mot de passe validé, activation de la 2FA obligatoire (15 min). */
export const AUD_ADMIN_ACTIVATION = 'admin-activation-2fa';
/** « Faire confiance à cet appareil » : dispense du code 2FA pendant 30 jours (mot de passe toujours exigé). */
export const AUD_ADMIN_APPAREIL = 'admin-appareil-confiance';
export const AUD_CLIENT = 'client-reservation';

interface RequeteAuth extends Request {
  adminId?: string;
  reservationId?: string;
}

function bearer(req: Request): string {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) throw new UnauthorizedException('Authentification requise');
  return h.slice(7);
}

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, @Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<RequeteAuth>();
    try {
      const p = await this.jwt.verifyAsync<{ sub: string }>(bearer(req), { secret: this.config.jwtAdminSecret, audience: AUD_ADMIN });
      req.adminId = p.sub;
      return true;
    } catch {
      throw new UnauthorizedException('Session expirée ou invalide');
    }
  }
}

@Injectable()
export class ClientReservationGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, @Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<RequeteAuth>();
    try {
      const p = await this.jwt.verifyAsync<{ sub: string }>(bearer(req), { secret: this.config.jwtClientSecret, audience: AUD_CLIENT });
      req.reservationId = p.sub;
      return true;
    } catch {
      throw new UnauthorizedException('Accès expiré : saisissez à nouveau votre référence et votre email');
    }
  }
}

export const AdminId = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<RequeteAuth>().adminId!);
export const ReservationId = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<RequeteAuth>().reservationId!);

/** Adresse IP (réelle si TRUST_PROXY=true) et navigateur, pour les journaux de sécurité. */
export const Ctx = createParamDecorator((_: unknown, ctx: ExecutionContext) => {
  const req = ctx.switchToHttp().getRequest<Request>();
  return { ip: req.ip ?? req.socket?.remoteAddress ?? 'inconnue', userAgent: req.headers['user-agent'] };
});
