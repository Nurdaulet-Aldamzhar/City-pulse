import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { District, DistrictRef } from '../common/types';
import { CompiledDistrict, compileDistricts } from '../nlp/analyzer';

/**
 * Все настройки в одном месте: переменные окружения (файл backend/.env подхватывается сам)
 * и список районов из config/districts.json.
 */
@Injectable()
export class AppConfigService {
  readonly city: string;
  readonly mapBounds: [[number, number], [number, number]];
  readonly districts: District[];
  readonly byId: Map<string, District>;
  readonly compiled: CompiledDistrict[];

  readonly adminToken: string;
  readonly dbPath: string;
  readonly seedDemo: boolean;

    constructor(env: ConfigService) {
    const file = env.get<string>('CONFIG_PATH') || path.join(process.cwd(), 'config', 'districts.json');
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as {
      city?: string;
      map?: { bounds?: [[number, number], [number, number]] };
      districts?: District[];
    };
    if (!Array.isArray(raw.districts) || raw.districts.length === 0) {
      throw new Error(`${file}: нужен непустой список districts`);
    }
    this.city = raw.city || 'Город';
    this.mapBounds = raw.map?.bounds ?? [[44.80, 65.43], [44.89, 65.57]];
    this.districts = raw.districts;
    this.byId = new Map(raw.districts.map((d) => [d.id, d]));
    this.compiled = compileDistricts(raw.districts);

    this.adminToken = env.get<string>('ADMIN_TOKEN') ?? '';
    this.dbPath = env.get<string>('DB_PATH') || path.join(process.cwd(), 'data', 'citypulse.db');
    this.seedDemo = env.get<string>('SEED_DEMO') === '1';
  }

  districtRef(id: string | null): DistrictRef | null {
    if (!id) return null;
    const d = this.byId.get(id);
    return d ? { id: d.id, name: d.name } : { id, name: id };
  }
}
