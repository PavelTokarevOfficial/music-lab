import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { InfrastructureModule } from './infrastructure/infrastructure.module.js';
import { PingModule } from './modules/ping/ping.module.js';
import { ModelsModule } from './modules/models/models.module.js';
import { AnalysisModule } from './modules/analysis/analysis.module.js';
import { RealtimeModule } from './modules/realtime/realtime.module.js';

@Module({
  imports: [InfrastructureModule, RealtimeModule, PingModule, ModelsModule, AnalysisModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
