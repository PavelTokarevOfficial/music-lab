import { Module } from '@nestjs/common';
import { MtgJamendoRuntimeService } from './runtimes/mtg-jamendo/mtg-jamendo-runtime.service.js';
import { AnalysisRuntimeRegistry } from './runtimes/analysis-runtime.registry.js';

@Module({
  providers: [MtgJamendoRuntimeService, AnalysisRuntimeRegistry],
  exports: [MtgJamendoRuntimeService, AnalysisRuntimeRegistry],
})
export class AnalysisRuntimeModule {}
