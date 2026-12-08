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
  await app.listen(app.get<AppConfig>(APP_CONFIG).port);
}
void bootstrap();
