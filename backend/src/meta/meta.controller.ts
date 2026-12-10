import { Controller, Get } from '@nestjs/common';
import { CATEGORIES } from '../common/categories';
import { AppConfigService } from '../core/app-config.service';

@Controller()
export class MetaController {
  constructor(private readonly config: AppConfigService) {}

  @Get('health')
  health() {
    return { ok: true, time: Date.now() };
  }

  /** Что фронтенду нужно знать при старте: город, районы, категории, нужен ли токен. */
  @Get('config')
  getConfig() {
    return {
      city: this.config.city,
            map: { bounds: this.config.mapBounds },
      adminProtected: Boolean(this.config.adminToken),
      categories: Object.values(CATEGORIES),
      districts: this.config.districts.map(({ id, name, where, center, polygon, streets }) => ({
        id, name, where, center, polygon, streets,
      })),
    };
  }
}
