import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module';
import { APP_CONFIG } from './config/env';
import type { AppConfig } from './config/env';
import { configurerApp } from './setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    rawBody: true, // nécessaire pour vérifier la signature des webhooks Stripe
  });
  configurerApp(app);
  const config = app.get<AppConfig>(APP_CONFIG);
  if (config.tvaMode === 'ASSUJETTI' && !config.cabinetTvaIntra) {
    new Logger('Factures').warn('TVA_MODE=ASSUJETTI sans CABINET_TVA_INTRA : le n° de TVA intracommunautaire est obligatoire sur les factures.');
  }
  await app.listen(config.port);
}
void bootstrap();
