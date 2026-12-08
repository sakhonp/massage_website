import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { APP_CONFIG } from './config/env';
import type { AppConfig } from './config/env';

/** Configuration HTTP partagée par main.ts et les tests e2e. */
export function configurerApp(app: INestApplication): void {
  const config = app.get<AppConfig>(APP_CONFIG);
  app.setGlobalPrefix('api');
  app.use(helmet());
  app.enableCors({ origin: config.corsOrigins, methods: ['GET', 'POST', 'DELETE'], allowedHeaders: ['Content-Type', 'Authorization'] });
  if (config.trustProxy) {
    // Derrière un reverse proxy (nginx, Render…) : vraie IP client pour la limitation de débit.
    (app.getHttpAdapter().getInstance() as { set: (k: string, v: unknown) => void }).set('trust proxy', 1);
  }
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // supprime les champs non déclarés
      forbidNonWhitelisted: true, // … et refuse la requête s'il y en a
      transform: true,
    }),
  );
  app.enableShutdownHooks();
}
