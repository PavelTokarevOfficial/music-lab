import { BadRequestException, Body, Controller, Delete, Get, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Express } from 'express';
import { AnalysisService } from './analysis.service.js';

const tempDir = resolve(process.cwd(), '.uploads');
mkdirSync(tempDir, { recursive: true });

const uploadInterceptor = {
  storage: diskStorage({
    destination: tempDir,
    filename: (_request: unknown, file: Express.Multer.File, callback: (error: Error | null, filename: string) => void) =>
      callback(null, `${Date.now()}-${file.originalname}`),
  }),
  limits: { fileSize: 100 * 1024 * 1024 },
};

@Controller('analysis')
export class AnalysisController {
  constructor(private readonly analysis: AnalysisService) {}

  @Get('files')
  listFiles() {
    return this.analysis.listFiles();
  }

  @Post('files')
  @UseInterceptors(FileInterceptor('file', uploadInterceptor))
  upload(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Audio file is required');
    return this.analysis.upload(file);
  }

  @Delete('files/:fileId')
  removeFile(@Param('fileId') fileId: string) {
    return this.analysis.removeFile(fileId);
  }

  @Post('files/:fileId/analyze')
  analyzeFile(
    @Param('fileId') fileId: string,
    @Body('catalogId') catalogId: string,
  ) {
    if (!catalogId) throw new BadRequestException('catalogId is required');
    return this.analysis.analyzeFile(fileId, catalogId);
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
    @Body('catalogId') catalogId: string,
  ) {
    if (!file) throw new BadRequestException('Audio file is required');
    if (!catalogId) {
      throw new BadRequestException('catalogId is required');
    }
    return this.analysis.create(file, catalogId);
  }

  @Get(':jobId')
  get(@Param('jobId') jobId: string) {
    return this.analysis.get(jobId);
  }
}
