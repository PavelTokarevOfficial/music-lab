import { Module } from '@nestjs/common';
import { AnalysisController } from './analysis.controller.js';
import { AnalysisService } from './analysis.service.js';
import { MtgJamendoRuntimeService } from './runtimes/mtg-jamendo/mtg-jamendo-runtime.service.js';
import { AnalysisRuntimeRegistry } from './runtimes/analysis-runtime.registry.js';
import { FilesModule } from '../files/files.module.js';

@Module({
  imports: [FilesModule],
  controllers: [AnalysisController],
  providers: [
    AnalysisService,
    MtgJamendoRuntimeService,
    AnalysisRuntimeRegistry,
  ],
})
export class AnalysisModule {}
