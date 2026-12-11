import { Module } from '@nestjs/common';
import { AnalysisController } from './analysis.controller.js';
import { AnalysisService } from './analysis.service.js';
import { ModelsModule } from '../models/models.module.js';
import { ModelRuntimeService } from '../models/model-runtime.service.js';

@Module({
  imports: [ModelsModule],
  controllers: [AnalysisController],
  providers: [AnalysisService, ModelRuntimeService],
})
export class AnalysisModule {}
