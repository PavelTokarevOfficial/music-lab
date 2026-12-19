import { BadRequestException, Controller, Get, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Express } from 'express';
import { AnalysisService } from './analysis.service.js';

const tempDir = resolve(process.cwd(), '.uploads');
mkdirSync(tempDir, { recursive: true });

@Controller('analysis')
export class AnalysisController {
  constructor(private readonly analysis: AnalysisService) {}

  @Post('files/:fileId/analyze')
  analyzeFile(@Param('fileId') fileId: string) {
    return this.analysis.analyzeFile(fileId);
  }

  @Post(':jobId/cancel')
  cancel(@Param('jobId') jobId: string) {
    return this.analysis.cancel(jobId);
  }

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: tempDir,
        filename: (_request, file, callback) =>
          callback(null, `${Date.now()}-${file.originalname}`),
      }),
      limits: { fileSize: 100 * 1024 * 1024 },
    }),
  )
  async create(
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('Audio file is required');
    return this.analysis.create(file);
  }

  @Get(':jobId')
  get(@Param('jobId') jobId: string) {
    return this.analysis.get(jobId);
  }
}
