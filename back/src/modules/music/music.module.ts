import { Module } from '@nestjs/common';
import { DownloadsModule } from '../downloads/downloads.module.js';
import { FeatureFlagsModule } from '../feature-flags/feature-flags.module.js';
import { MusicController } from './music.controller.js';
import { MusicLibraryService } from './music-library.service.js';
import { MusicService } from './music.service.js';
import { TrackProcessingService } from './track-processing.service.js';
import { InternalTextAnalysisController } from './internal-text-analysis.controller.js';
import { InternalAnalysisController } from './internal-analysis.controller.js';

@Module({
  imports: [DownloadsModule, FeatureFlagsModule],
  controllers: [
    MusicController,
    InternalTextAnalysisController,
    InternalAnalysisController,
  ],
  providers: [MusicService, MusicLibraryService, TrackProcessingService],
  exports: [MusicService],
})
export class MusicModule {}
