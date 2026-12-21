import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { InfrastructureModule } from './infrastructure/infrastructure.module.js';
import { KafkaModule } from './infrastructure/kafka/kafka.module.js';
import { RealtimeModule } from './modules/realtime/realtime.module.js';
import { MusicModule } from './modules/music/music.module.js';
import { DownloadsModule } from './modules/downloads/downloads.module.js';
import { FeatureFlagsModule } from './modules/feature-flags/feature-flags.module.js';

@Module({
  imports: [
    InfrastructureModule,
    KafkaModule,
    RealtimeModule,
    MusicModule,
    DownloadsModule,
    FeatureFlagsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
