/**
 * Ручное добавление демо-данных: npm run seed [-- --force]
 * Без --force команда ничего не делает, если в базе уже есть обращения.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ComplaintsService } from './complaints/complaints.service';
import { SeedService } from './seed/seed.service';

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const complaints = app.get(ComplaintsService);
    const force = process.argv.includes('--force');
    if (!complaints.isEmpty() && !force) {
      console.log('В базе уже есть обращения. Чтобы добавить демо-данные всё равно: npm run seed -- --force');
      return;
    }
    const res = app.get(SeedService).run();
    console.log(`Создано обращений: ${res.created}`, res.byCategory);
  } finally {
    await app.close();
  }
}

void main();
