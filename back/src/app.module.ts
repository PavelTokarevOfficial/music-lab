import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PingModule } from './ping/ping.module.js';

@Module({
  imports: [PingModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
