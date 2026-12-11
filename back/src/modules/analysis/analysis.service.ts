import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync, unlinkSync } from 'node:fs';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { parseFile } from 'music-metadata';
import type { Express } from 'express';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { S3Service } from '../../infrastructure/s3/s3.service.js';
import { ModelManagerService } from '../models/model-manager.service.js';
import { ModelRuntimeService } from '../models/model-runtime.service.js';
import { AnalysisGateway } from './analysis.gateway.js';

@Injectable()
export class AnalysisService {
  private readonly logger = new Logger(AnalysisService.name);
  private readonly cancellationControllers = new Map<string, AbortController>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
    private readonly manager: ModelManagerService,
    private readonly runtime: ModelRuntimeService,
    private readonly gateway: AnalysisGateway,
  ) {}

  private async broadcastLibrary() {
    const files = await this.listFiles();
    this.gateway.broadcastLibrary(files);
  }

  async listFiles() {
    return this.prisma.storedFile.findMany({
      where: { fileType: 'AUDIO' },
      orderBy: { createdAt: 'desc' },
      include: {
        audioJobs: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { result: true, model: true },
        },
      },
    });
  }

  async upload(file: Express.Multer.File) {
    if (!file.mimetype.startsWith('audio/')) {
      unlinkSync(file.path);
      throw new Error('Only audio files are supported');
    }

    let metadata;
    try {
      metadata = await parseFile(file.path);
    } catch (error) {
      unlinkSync(file.path);
      throw error;
    }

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
    unlinkSync(file.path);
    await this.broadcastLibrary();
    return storedFile;
  }

  async removeFile(fileId: string) {
    const storedFile = await this.prisma.storedFile.findUnique({
      where: { id: fileId },
    });
    if (!storedFile) throw new Error('Audio file not found');
    await this.s3.delete(storedFile.s3Key);
    await this.prisma.storedFile.delete({ where: { id: fileId } });
    await this.broadcastLibrary();
  }

  async analyzeFile(fileId: string, catalogId: string) {
    await this.manager.getInstalled(catalogId);
    const storedFile = await this.prisma.storedFile.findUnique({
      where: { id: fileId },
    });
    if (!storedFile) throw new Error('Audio file not found');

    const model = await this.prisma.model.findUniqueOrThrow({
      where: { catalogId },
    });
    const job = await this.prisma.analysisJob.create({
      data: {
        status: 'PENDING',
        progress: 0,
        stage: 'Queued',
        audioFileId: storedFile.id,
        modelId: model.id,
      },
    });
    const controller = new AbortController();
    this.cancellationControllers.set(job.id, controller);
    await this.broadcastLibrary();

    void this.processFromS3(job.id, catalogId, storedFile.s3Key, controller);
    return this.prisma.analysisJob.findUnique({
      where: { id: job.id },
      include: { result: true, audioFile: true, model: true },
    });
  }

  private async processFromS3(
    jobId: string,
    catalogId: string,
    s3Key: string,
    controller: AbortController,
  ) {
    const tempPath = resolve(tmpdir(), `music-lab-${randomUUID()}.audio`);
    try {
      if (controller.signal.aborted) throw new Error('Analysis cancelled');
      await this.prisma.analysisJob.update({
        where: { id: jobId },
        data: { status: 'PROCESSING', progress: 10, stage: 'Downloading audio', startedAt: new Date() },
      });
      await this.broadcastLibrary();
      await pipeline(
        await this.s3.download(s3Key),
        createWriteStream(tempPath),
      );
      if (controller.signal.aborted) throw new Error('Analysis cancelled');
      await this.prisma.analysisJob.update({
        where: { id: jobId },
        data: { progress: 25, stage: 'Preparing audio' },
      });
      await this.broadcastLibrary();
      await this.process(jobId, catalogId, tempPath, controller);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Analysis failed';
      await this.finishError(jobId, controller, message);
      if (existsSync(tempPath)) unlinkSync(tempPath);
      this.cancellationControllers.delete(jobId);
    }
  }

  async create(file: Express.Multer.File, catalogId: string) {
    await this.manager.getInstalled(catalogId);
    if (!file.mimetype.startsWith('audio/')) {
      unlinkSync(file.path);
      throw new Error('Only audio files are supported');
    }

    let metadata;
    try {
      metadata = await parseFile(file.path);
    } catch (error) {
      unlinkSync(file.path);
      throw error;
    }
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

    const model = await this.prisma.model.findUniqueOrThrow({
      where: { catalogId },
    });
    const job = await this.prisma.analysisJob.create({
      data: {
        status: 'PENDING',
        progress: 0,
        stage: 'Queued',
        audioFileId: storedFile.id,
        modelId: model.id,
      },
    });
    const controller = new AbortController();
    this.cancellationControllers.set(job.id, controller);
    await this.broadcastLibrary();

    void this.process(job.id, catalogId, file.path, controller);
    return this.prisma.analysisJob.findUnique({
      where: { id: job.id },
      include: { result: true, audioFile: true, model: true },
    });
  }

  async get(jobId: string) {
    return this.prisma.analysisJob.findUnique({
      where: { id: jobId },
      include: { result: true, audioFile: true, model: true },
    });
  }

  async cancel(jobId: string) {
    const job = await this.prisma.analysisJob.findUnique({ where: { id: jobId } });
    if (!job) throw new Error('Analysis job not found');
    if (job.status === 'COMPLETED' || job.status === 'FAILED' || job.status === 'CANCELLED') {
      return job;
    }
    this.cancellationControllers.get(jobId)?.abort();
    const cancelled = await this.prisma.analysisJob.update({
      where: { id: jobId },
      data: {
        status: 'CANCELLED',
        stage: 'Cancelled',
        errorMessage: 'Analysis cancelled by user',
        completedAt: new Date(),
      },
    });
    await this.broadcastLibrary();
    return cancelled;
  }

  private async finishError(
    jobId: string,
    controller: AbortController,
    message: string,
  ) {
    if (controller.signal.aborted) {
      await this.prisma.analysisJob.update({
        where: { id: jobId },
        data: {
          status: 'CANCELLED',
          stage: 'Cancelled',
          errorMessage: 'Analysis cancelled by user',
          completedAt: new Date(),
        },
      });
      await this.broadcastLibrary();
      return;
    }
    await this.prisma.analysisJob.update({
      where: { id: jobId },
      data: {
        status: 'FAILED',
        progress: 0,
        stage: 'Failed',
        errorMessage: message,
        completedAt: new Date(),
      },
    });
    await this.broadcastLibrary();
  }

  private async process(
    jobId: string,
    catalogId: string,
    filePath: string,
    controller?: AbortController,
  ) {
    try {
      if (controller?.signal.aborted) throw new Error('Analysis cancelled');
      await this.prisma.analysisJob.update({
        where: { id: jobId },
        data: { status: 'PROCESSING', progress: 25, stage: 'Preparing audio', startedAt: new Date() },
      });
      await this.broadcastLibrary();
      const genres = await this.runtime.classify(
        catalogId,
        filePath,
        async (progress, stage) => {
          if (controller?.signal.aborted) return;
          await this.prisma.analysisJob.update({
            where: { id: jobId },
            data: { progress, stage },
          });
          await this.broadcastLibrary();
        },
        controller?.signal,
      );
      if (controller?.signal.aborted) throw new Error('Analysis cancelled');
      const job = await this.prisma.analysisJob.findUnique({
        where: { id: jobId },
        include: { audioFile: true, model: true },
      });
      if (!job) throw new Error('Analysis job disappeared');
      const duration =
        typeof (job.audioFile.metadata as { duration?: number } | null)?.duration ===
        'number'
          ? (job.audioFile.metadata as { duration: number }).duration
          : 0;

      await this.prisma.analysisResult.create({
        data: {
          jobId,
          genres: JSON.parse(JSON.stringify(genres)),
          duration,
          modelName: job.model.name,
          modelVersion: job.model.version,
        },
      });
      await this.prisma.analysisJob.update({
        where: { id: jobId },
        data: { status: 'COMPLETED', progress: 100, stage: 'Completed', completedAt: new Date() },
      });
      await this.broadcastLibrary();
      this.logger.log(`Analysis job ${jobId} completed`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Inference failed';
      if (controller) {
        await this.finishError(jobId, controller, message);
      } else {
        await this.prisma.analysisJob.update({
          where: { id: jobId },
          data: { status: 'FAILED', progress: 0, stage: 'Failed', errorMessage: message, completedAt: new Date() },
        });
        await this.broadcastLibrary();
      }
      if (!controller?.signal.aborted) {
        this.logger.error(`Analysis job ${jobId} failed: ${message}`);
      }
    } finally {
      if (controller) this.cancellationControllers.delete(jobId);
      if (filePath) {
        try {
          unlinkSync(filePath);
        } catch {
          // File may already have been removed.
        }
      }
    }
  }
}
