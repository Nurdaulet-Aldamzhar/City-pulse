import { Global, Module } from '@nestjs/common';
import { NlpService } from '../nlp/nlp.service';
import { AdminGuard } from './admin.guard';
import { AppConfigService } from './app-config.service';
import { DatabaseService } from './database.service';
import { EventsService } from './events.service';
import { GeocoderService } from './geocoder.service';
import { GeminiService } from '../nlp/gemini.service';

/** Общие сервисы, доступные во всех модулях без повторного импорта. */
@Global()
@Module({
  providers: [AppConfigService, DatabaseService, EventsService, NlpService, AdminGuard, GeocoderService, GeminiService],
  exports: [AppConfigService, DatabaseService, EventsService, NlpService, AdminGuard, GeocoderService, GeminiService],
})
export class CoreModule {}