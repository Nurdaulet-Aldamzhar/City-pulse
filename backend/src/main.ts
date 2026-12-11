import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);

  // За обратным прокси (nginx, Caddy) включите TRUST_PROXY=1, чтобы ограничение частоты видело настоящий IP.
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'default-src': ["'self'"],
          'script-src': ["'self'"],
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          'font-src': ['https://fonts.gstatic.com'],
          'img-src': [
            "'self'",
            'data:',
            'blob:',
            'https://*.tile.openstreetmap.org',
            'https://server.arcgisonline.com',
          ],
          'connect-src': ["'self'"],
          'upgrade-insecure-requests': null,
        },
      },
      strictTransportSecurity: false, // включите на уровне HTTPS-прокси
    }),
  );

  // Если фронтенд и бэкенд хостятся раздельно, перечислите адреса фронтенда через запятую.
  if (process.env.CORS_ORIGIN) app.enableCors({ origin: process.env.CORS_ORIGIN.split(',') });

  // После `npm run build` бэкенд сам раздаёт собранный React из frontend/dist.
  const dist = process.env.FRONTEND_DIST || path.join(process.cwd(), '..', 'frontend', 'dist');
  const serveFrontend = fs.existsSync(path.join(dist, 'index.html'));
  if (serveFrontend) app.useStaticAssets(dist);

  app.enableShutdownHooks();

  const port = Number(process.env.PORT || 3000);
  await app.listen(port, process.env.HOST || '0.0.0.0');

  const log = new Logger('CityPulse');
  log.log(`API: http://localhost:${port}/api/health`);
  if (serveFrontend) log.log(`Сайт: http://localhost:${port}  (админка: http://localhost:${port}/#/admin)`);
  else log.log('Фронтенд не собран. Для разработки запустите его отдельно: npm run dev (порт 5173).');
  if (!process.env.ADMIN_TOKEN) log.warn('ADMIN_TOKEN не задан: панель администрации открыта всем.');
}

void bootstrap();