import { Global, Injectable, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

export type Tx = Prisma.TransactionClient;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Transaction pour les écritures sensibles (planning, paiements, bons, factures).
   * READ COMMITTED : après avoir obtenu un verrou (SELECT ... FOR UPDATE), les
   * lectures suivantes voient les données validées par la transaction précédente.
   */
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.$transaction(fn, {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      maxWait: 10_000,
      timeout: 20_000,
    });
  }
}

/** Verrou global du planning : sérialise toutes les écritures qui touchent à la table. */
export async function lockPlanning(tx: Tx): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ id: number }>>`SELECT id FROM Cabinet WHERE id = 1 FOR UPDATE`;
  if (rows.length === 0) {
    throw new Error('Ligne Cabinet absente : lancer `npx prisma db seed`');
  }
}

/** Verrouille un bon cadeau (évite la double dépense d'un même solde). */
export async function lockBonCadeau(tx: Tx, bonId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM BonCadeau WHERE id = ${bonId} FOR UPDATE`;
}

export function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
}

@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
