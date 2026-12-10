import { INestApplication, ValidationPipe } from '@nestjs/common';

/** Общие настройки приложения. Используются и в main.ts, и в тестах. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
}
