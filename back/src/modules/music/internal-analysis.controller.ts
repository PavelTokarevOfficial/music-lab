import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { TrackProcessingService } from './track-processing.service.js';

@Controller('internal/analysis-state')
export class InternalAnalysisController {
  constructor(private readonly processing: TrackProcessingService) {}

  @Get()
  async state(
    @Headers('x-internal-token') token: string | undefined,
    @Query('type') type?: string,
    @Query('trackId') trackId?: string,
    @Query('runId') runId?: string,
  ): Promise<{ shouldRun: boolean }> {
    if ((token ?? '') !== (process.env.INTERNAL_SERVICE_TOKEN ?? '')) {
      throw new UnauthorizedException();
    }
    if (!trackId || !runId || (type !== 'genre' && type !== 'text')) {
      throw new BadRequestException('type, trackId and runId are required');
    }
    return this.processing.getAnalysisState(type, trackId, runId);
  }
}
