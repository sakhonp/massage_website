import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { createObserveModule } from '@nestjs/observe';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AbonnementsController, AdminAbonnementsController } from './abonnements/abonnements.controller';
import { AbonnementsService } from './abonnements/abonnements.service';
import { AdminAuthController, AdminController } from './admin/admin.controller';
import { AdminService } from './admin/admin.service';
import { AdminAgendaController, AgendaController } from './agenda/agenda.controller';
import { AgendaService } from './agenda/agenda.service';
import { AuthService } from './auth/auth.service';
import { AdminGuard, ClientReservationGuard } from './auth/guards';
import { JournalService } from './auth/journal.service';
import { VentesService } from './admin/ventes.service';
import { AchatBonService, BonsCadeauxController } from './bons-cadeaux/bons-cadeaux.controller';
import { BonsCadeauxService } from './bons-cadeaux/bons-cadeaux.service';
import { AppConfigModule } from './config/config.module';
import { EmailSenderService } from './emails/email-sender.service';
import { OutboxService } from './emails/outbox.service';
import { FacturesService } from './factures/factures.service';
import { HealthController } from './health.controller';
import { ConfirmationService } from './paiements/confirmation.service';
import { StripeService } from './paiements/stripe.service';
import { WebhookController } from './paiements/webhook.controller';
import { WebhookService } from './paiements/webhook.service';
import { PlanningService } from './planning/planning.service';
import { PrismaModule } from './prisma/prisma.service';
import { ExpirationJob } from './reservations/expiration.job';
import { CatalogueController, ReservationsController } from './reservations/reservations.controller';
import { ReservationsService } from './reservations/reservations.service';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

// Les tâches planifiées (emails, expirations) sont désactivées en test.
const jobs = process.env.DISABLE_JOBS === 'true' ? [] : [ScheduleModule.forRoot()];

@Module({
  imports: [
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'backend',
    }),
    AppConfigModule,
    PrismaModule,
    JwtModule.register({}), // secrets passés à chaque appel (admin / client distincts)
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 120 }],
      skipIf: () => process.env.DISABLE_THROTTLE === 'true', // tests de concurrence uniquement
    }),
    ...jobs,
  ],
  controllers: [
    HealthController,
    CatalogueController,
    ReservationsController,
    BonsCadeauxController,
    WebhookController,
    AdminAuthController,
    AdminController,
    AbonnementsController,
    AdminAbonnementsController,
    AgendaController,
    AdminAgendaController,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    AdminGuard,
    ClientReservationGuard,
    PlanningService,
    BonsCadeauxService,
    AchatBonService,
    FacturesService,
    OutboxService,
    EmailSenderService,
    StripeService,
    ConfirmationService,
    WebhookService,
    ReservationsService,
    ExpirationJob,
    AdminService,
    AbonnementsService,
    AgendaService,
    AuthService,
    JournalService,
    VentesService,
  ],
})
export class AppModule {}
