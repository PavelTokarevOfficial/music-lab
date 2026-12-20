import { Module } from '@nestjs/common';
import { MusicController } from './music.controller.js';
import { MusicService } from './music.service.js';
import { DownloadsModule } from '../downloads/downloads.module.js';

@Module({
  imports: [DownloadsModule],
  controllers: [MusicController],
  providers: [MusicService],
})
export class MusicModule {}
