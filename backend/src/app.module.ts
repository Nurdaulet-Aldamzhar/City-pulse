import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AlertsModule } from './alerts/alerts.module';
import { ClustersModule } from './clusters/clusters.module';
import { ComplaintsModule } from './complaints/complaints.module';
import { CoreModule } from './core/core.module';
import { EventsController } from './events/events.controller';
import { MetaController } from './meta/meta.controller';
import { SeedModule } from './seed/seed.module';
import { StatsModule } from './stats/stats.module';

@Module({
  imports: [
    // Читает backend/.env и переменные окружения.
    ConfigModule.forRoot({ isGlobal: true }),
    // Ограничение частоты: сколько обращений в минуту принимать с одного адреса.
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (env: ConfigService) => [
        { ttl: 60_000, limit: Number(env.get('RATE_LIMIT_PER_MIN')) || 20 },
      ],
    }),
    CoreModule,
    ComplaintsModule,
    ClustersModule,
    AlertsModule,
    StatsModule,
    SeedModule,
  ],
  controllers: [MetaController, EventsController],
})
export class AppModule {}
