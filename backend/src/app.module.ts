import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { ThrottlerModule } from "@nestjs/throttler";
import { AiModule } from "./ai/ai.module";
import { AlertsModule } from "./alerts/alerts.module";
import { AuditModule } from "./audit/audit.module";
import { AuthModule } from "./auth/auth.module";
import { ClustersModule } from "./clusters/clusters.module";
import { ComplaintsModule } from "./complaints/complaints.module";
import { CoreModule } from "./core/core.module";
import { EventsController } from "./events/events.controller";
import { HandoffModule } from "./handoff/handoff.module";
import { MetaController } from "./meta/meta.controller";
import { SeedModule } from "./seed/seed.module";
import { StatsModule } from "./stats/stats.module";
import { NotificationsModule } from "./notifications/notifications.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (env: ConfigService) => [
        {
          ttl: 60_000,
          limit: Number(env.get("RATE_LIMIT_PER_MIN")) || 20,
        },
      ],
    }),
    CoreModule,
    AuditModule,
    AuthModule,
    ComplaintsModule,
    ClustersModule,
    AlertsModule,
    StatsModule,
    NotificationsModule,
    AiModule,
    HandoffModule,
    SeedModule,
  ],
  controllers: [MetaController, EventsController],
})
export class AppModule {}