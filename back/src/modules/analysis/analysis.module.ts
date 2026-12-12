import { Module } from '@nestjs/common';
import { AnalysisController } from './analysis.controller.js';
import { AnalysisService } from './analysis.service.js';
import { MtgJamendoRuntimeService } from './mtg-jamendo-runtime.service.js';

@Module({
  controllers: [AnalysisController],
  providers: [AnalysisService, MtgJamendoRuntimeService],
})
export class AnalysisModule {}
