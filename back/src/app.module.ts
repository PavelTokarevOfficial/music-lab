import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { InfrastructureModule } from './infrastructure/infrastructure.module.js';
import { AnalysisModule } from './modules/analysis/analysis.module.js';
import { RealtimeModule } from './modules/realtime/realtime.module.js';
import { FilesModule } from './modules/files/files.module.js';
import { MusicModule } from './modules/music/music.module.js';
import { DownloadsModule } from './modules/downloads/downloads.module.js';

@Module({
  imports: [InfrastructureModule, RealtimeModule, FilesModule, AnalysisModule, MusicModule, DownloadsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
