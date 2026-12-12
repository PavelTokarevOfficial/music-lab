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
import { MtgJamendoRuntimeService, MTG_JAMENDO_MODEL_NAME, MTG_JAMENDO_MODEL_VERSION } from './mtg-jamendo-runtime.service.js';
import { AnalysisGateway } from './analysis.gateway.js';

@Injectable()
export class AnalysisService {
  private readonly logger = new Logger(AnalysisService.name);
  private readonly cancellationControllers = new Map<string, AbortController>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
    private readonly runtime: MtgJamendoRuntimeService,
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
          include: { result: true },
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

  async analyzeFile(fileId: string) {
    const storedFile = await this.prisma.storedFile.findUnique({
      where: { id: fileId },
    });
    if (!storedFile) throw new Error('Audio file not found');

    const job = await this.prisma.analysisJob.create({
      data: {
        status: 'PENDING',
        progress: 0,
        stage: 'Queued',
        audioFileId: storedFile.id,
      },
    });
    const controller = new AbortController();
    this.cancellationControllers.set(job.id, controller);
    await this.broadcastLibrary();

    void this.processFromS3(job.id, storedFile.s3Key, controller);
    return this.prisma.analysisJob.findUnique({
      where: { id: job.id },
      include: { result: true, audioFile: true },
    });
  }

  private async processFromS3(
    jobId: string,
    s3Key: string,
    controller: AbortController,
  ) {
    const tempPath = resolve(tmpdir(), `music-lab-${randomUUID()}.audio`);
    const startedAt = Date.now();
    this.logger.log(`Analysis ${jobId} started: downloading stored audio for MTG-Jamendo`);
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
      this.logger.log(`Analysis ${jobId}: audio download finished in ${Date.now() - startedAt}ms`);
      if (controller.signal.aborted) throw new Error('Analysis cancelled');
      await this.prisma.analysisJob.update({
        where: { id: jobId },
        data: { progress: 25, stage: 'Preparing audio' },
      });
      await this.broadcastLibrary();
      await this.process(jobId, tempPath, controller);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Analysis failed';
      this.logger.error(`Analysis ${jobId} failed while downloading audio: ${message}`, error instanceof Error ? error.stack : undefined);
      await this.finishError(jobId, controller, message);
      if (existsSync(tempPath)) unlinkSync(tempPath);
      this.cancellationControllers.delete(jobId);
    }
  }

  async create(file: Express.Multer.File) {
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

    const job = await this.prisma.analysisJob.create({
      data: {
        status: 'PENDING',
        progress: 0,
        stage: 'Queued',
        audioFileId: storedFile.id,
      },
    });
    const controller = new AbortController();
    this.cancellationControllers.set(job.id, controller);
    await this.broadcastLibrary();

    void this.process(job.id, file.path, controller);
    return this.prisma.analysisJob.findUnique({
      where: { id: job.id },
      include: { result: true, audioFile: true },
    });
  }

  async get(jobId: string) {
    return this.prisma.analysisJob.findUnique({
      where: { id: jobId },
      include: { result: true, audioFile: true },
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
    filePath: string,
    controller?: AbortController,
  ) {
    const startedAt = Date.now();
    let lastLoggedProgress = 0;
    let lastLoggedStage = '';
    this.logger.log(`Analysis ${jobId} started: model=MTG-Jamendo Genre`);
    try {
      if (controller?.signal.aborted) throw new Error('Analysis cancelled');
      await this.prisma.analysisJob.update({
        where: { id: jobId },
        data: { status: 'PROCESSING', progress: 25, stage: 'Preparing audio', startedAt: new Date() },
      });
      await this.broadcastLibrary();
      const genres = await this.runtime.classify(
        filePath,
        async (progress, stage) => {
          if (controller?.signal.aborted) return;
          if (stage !== lastLoggedStage || progress >= lastLoggedProgress + 5) {
            this.logger.log(`Analysis ${jobId}: ${progress}% ${stage}`);
            lastLoggedStage = stage;
            lastLoggedProgress = progress;
          }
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
        include: { audioFile: true },
      });
      if (!job) throw new Error('Analysis job disappeared');
      const processingTimeMs = Date.now() - startedAt;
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
          processingTimeMs,
          modelName: MTG_JAMENDO_MODEL_NAME,
          modelVersion: MTG_JAMENDO_MODEL_VERSION,
        },
      });
      await this.prisma.analysisJob.update({
        where: { id: jobId },
        data: { status: 'COMPLETED', progress: 100, stage: 'Completed', completedAt: new Date() },
      });
      await this.broadcastLibrary();
      this.logger.log(`Analysis ${jobId} completed in ${Date.now() - startedAt}ms with ${genres.length} labels`);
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
        this.logger.error(`Analysis ${jobId} failed after ${Date.now() - startedAt}ms: ${message}`, error instanceof Error ? error.stack : undefined);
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
