import { BadRequestException, Controller, Delete, Get, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Express } from 'express';
import { FilesService } from './files.service.js';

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

@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Get()
  list() {
    return this.files.list();
  }

  @Post()
  @UseInterceptors(FileInterceptor('file', uploadInterceptor))
  upload(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Audio file is required');
    return this.files.upload(file);
  }

  @Delete(':fileId')
  remove(@Param('fileId') fileId: string) {
    return this.files.remove(fileId);
  }
}
