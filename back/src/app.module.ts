import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { InfrastructureModule } from './infrastructure/infrastructure.module.js';
import { PingModule } from './modules/ping/ping.module.js';

@Module({
  imports: [InfrastructureModule, PingModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
