import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { District } from '../src/common/types';
import { compileDistricts } from '../src/nlp/analyzer';

/** Запускает приложение с чистой базой в памяти. Переменные окружения можно переопределить. */
export async function createTestApp(env: Record<string, string> = {}): Promise<INestApplication> {
  Object.assign(
    process.env,
    { DB_PATH: ':memory:', ADMIN_TOKEN: '', SEED_DEMO: '', RATE_LIMIT_PER_MIN: '1000' },
    env,
  );
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

export function loadDistricts(): District[] {
  const file = path.join(process.cwd(), 'config', 'districts.json');
  return (JSON.parse(fs.readFileSync(file, 'utf8')) as { districts: District[] }).districts;
}

export const compiledDistricts = () => compileDistricts(loadDistricts());

export const HOUR = 3600e3;
