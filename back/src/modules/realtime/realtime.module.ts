import { Global, Module } from '@nestjs/common';
import { AnalysisGateway } from '../analysis/analysis.gateway.js';

@Global()
@Module({
  providers: [AnalysisGateway],
  exports: [AnalysisGateway],
})
export class RealtimeModule {}
