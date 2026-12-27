import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { Public } from '../auth/decorators.js';
import { TrackProcessingService } from './track-processing.service.js';

@Public()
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
    if (
      !trackId ||
      !runId ||
      (type !== 'genre' && type !== 'text' && type !== 'vector')
    ) {
      throw new BadRequestException('type, trackId and runId are required');
    }
    return this.processing.getAnalysisState(
      type as 'genre' | 'text' | 'vector',
      trackId,
      runId,
    );
  }
}
