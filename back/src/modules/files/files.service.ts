import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createReadStream, unlinkSync } from 'node:fs';
import type { Express } from 'express';
import { parseFile } from 'music-metadata';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { S3Service } from '../../infrastructure/s3/s3.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
    private readonly realtime: RealtimeGateway,
  ) {}

  async get(fileId: string) {
    const storedFile = await this.prisma.storedFile.findUnique({
      where: { id: fileId },
    });
    if (!storedFile) throw new BadRequestException('Audio file not found');
    return storedFile;
  }

  async list() {
    return this.prisma.storedFile.findMany({
      where: { fileType: 'AUDIO' },
      orderBy: { createdAt: 'desc' },
      include: {
        audioJobs: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { result: true },
        },
      },
    });
  }

  async upload(file: Express.Multer.File) {
    if (!file.mimetype.startsWith('audio/')) {
      this.removeTempFile(file.path);
      throw new BadRequestException('Only audio files are supported');
    }

    let metadata;
    try {
      metadata = await parseFile(file.path);
    } catch (error) {
      this.removeTempFile(file.path);
      throw error;
    }

    try {
      const duration = metadata.format.duration ?? 0;
      const extension = file.originalname.split('.').pop()?.toLowerCase() ?? 'bin';
      const key = `audio/${randomUUID()}.${extension}`;
      await this.s3.upload(key, createReadStream(file.path), file.mimetype);

      const storedFile = await this.prisma.storedFile.create({
        data: {
          fileType: 'AUDIO',
          originalName: file.originalname,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          s3Key: key,
          s3Bucket: this.s3.config.bucket,
          metadata: { duration },
        },
      });
      await this.broadcastLibrary();
      return storedFile;
    } finally {
      this.removeTempFile(file.path);
    }
  }

  async remove(fileId: string) {
    const storedFile = await this.prisma.storedFile.findUnique({
      where: { id: fileId },
    });
    if (!storedFile) throw new BadRequestException('Audio file not found');
    await this.s3.delete(storedFile.s3Key);
    await this.prisma.storedFile.delete({ where: { id: storedFile.id } });
    await this.broadcastLibrary();
  }

  async broadcastLibrary() {
    const files = await this.list();
    this.realtime.publish('library-updated', files);
  }

  private removeTempFile(path: string) {
    try {
      unlinkSync(path);
    } catch {
      // The temp file may already have been removed.
    }
  }
}
