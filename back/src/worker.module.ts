import { Module } from '@nestjs/common';
import { InfrastructureModule } from './infrastructure/infrastructure.module.js';
import { KafkaModule } from './infrastructure/kafka/kafka.module.js';
import { AnalysisRuntimeModule } from './modules/analysis/analysis-runtime.module.js';
import { AnalysisWorkerService } from './modules/analysis/analysis-worker.service.js';

@Module({
  imports: [InfrastructureModule, KafkaModule, AnalysisRuntimeModule],
  providers: [AnalysisWorkerService],
})
export class WorkerModule {}
