import { Module } from '@nestjs/common';
import { CoreModule } from '../core/core.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiController } from './ai.controller';

@Module({ imports: [CoreModule, NotificationsModule], controllers: [AiController] })
export class AiModule {}