import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService, Tx } from '../prisma/prisma.service';

export interface ContexteRequete {
  ip: string;
  userAgent?: string;
}

/**
 * Journal des actions sensibles de l'espace praticien : qui a encaissé,
 * annulé, bloqué, exporté quoi, quand et depuis quelle adresse IP.
 * Les lignes ne sont jamais modifiées ni supprimées par l'application.
 */
@Injectable()
export class JournalService {
  constructor(private readonly prisma: PrismaService) {}

  async ajouter(
    args: { adminId?: string; action: string; cible?: string; details?: Record<string, unknown>; ctx?: ContexteRequete },
    db: PrismaService | Tx = this.prisma,
  ) {
    await db.journalAction.create({
      data: {
        adminId: args.adminId,
        action: args.action,
        cible: args.cible,
        details: (args.details ?? undefined) as Prisma.InputJsonValue | undefined,
        ip: args.ctx?.ip,
      },
    });
  }
}
