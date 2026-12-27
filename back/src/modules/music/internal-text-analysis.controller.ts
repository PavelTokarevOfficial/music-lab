import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { Public } from '../auth/decorators.js';
import { TrackProcessingService } from './track-processing.service.js';

@Public()
@Controller('internal/text-analysis')
export class InternalTextAnalysisController {
  constructor(private readonly processing: TrackProcessingService) {}

  @Post('status')
  async status(
    @Headers('x-internal-token') token: string | undefined,
    @Body() body: {
      trackId?: string;
      status?: string;
      runId?: string;
      s3Key?: string;
      error?: string;
      processingTimeMs?: number;
      progress?: number;
      stage?: string;
    },
  ): Promise<{ status: 'ok' }> {
    if ((token ?? '') !== (process.env.INTERNAL_SERVICE_TOKEN ?? '')) {
      throw new UnauthorizedException();
    }
    if (!body.trackId || !body.status) {
      throw new BadRequestException('trackId and status are required');
    }
    await this.processing.updateTextAnalysisStatus({
      trackId: body.trackId,
      status: body.status,
      runId: body.runId,
      s3Key: body.s3Key,
      error: body.error,
      processingTimeMs: body.processingTimeMs,
      progress: body.progress,
      stage: body.stage,
    });
    return { status: 'ok' };
  }
}
