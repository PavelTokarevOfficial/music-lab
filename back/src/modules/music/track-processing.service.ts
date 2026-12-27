import {
  BadRequestException,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleInit,
} from '@nestjs/common';
import type { Track } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { rm, stat } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { KafkaService } from '../../infrastructure/kafka/kafka.service.js';
import {
  KAFKA_TOPICS,
  type AnalysisCompleted,
  type AnalysisFailed,
  type AnalysisJob,
  type AnalysisProgress,
  type DownloadCompleted,
  type DownloadFailed,
  type DownloadJob,
  type DownloadProgress,
  type TextAnalysisJob,
  type VectorAnalysisCompleted,
  type VectorAnalysisJob,
} from '../../infrastructure/kafka/kafka.topics.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { S3Service } from '../../infrastructure/s3/s3.service.js';
import { DownloadsService } from '../downloads/downloads.service.js';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service.js';
import { jsonValue, MusicLibraryService } from './music-library.service.js';

const API_GROUP_ID = process.env.API_KAFKA_GROUP_ID ?? 'music-lab-api';
const STALE_JOB_MS = Number(process.env.STALE_JOB_MS ?? 15 * 60 * 1000);
const WORKER_TIMEOUT_MS = 5_000;

type AnalysisKind = 'genre' | 'text' | 'vector';

@Injectable()
export class TrackProcessingService
  implements OnModuleInit, OnApplicationBootstrap
{
  private readonly logger = new Logger(TrackProcessingService.name);
  private readonly genreAnalysisUrl =
    process.env.GENRE_ANALYSIS_URL ?? 'http://localhost:8001';
  private readonly textAnalysisUrl =
    process.env.TEXT_ANALYSIS_URL ?? 'http://localhost:8002';
  private readonly vectorAnalysisUrl =
    process.env.VECTOR_ANALYSIS_URL ?? 'http://localhost:8003';

  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
    private readonly kafka: KafkaService,
    private readonly downloads: DownloadsService,
    private readonly library: MusicLibraryService,
    private readonly flags: FeatureFlagsService,
  ) {}

  onModuleInit(): void {
    this.kafka.subscribe<DownloadProgress>(
      KAFKA_TOPICS.downloadProgress,
      `${API_GROUP_ID}-${KAFKA_TOPICS.downloadProgress}`,
      (event) => this.onDownloadProgress(event),
    );
    this.kafka.subscribe<DownloadCompleted>(
      KAFKA_TOPICS.downloadCompleted,
      `${API_GROUP_ID}-${KAFKA_TOPICS.downloadCompleted}`,
      (event) => this.onDownloadCompleted(event),
    );
    this.kafka.subscribe<DownloadFailed>(
      KAFKA_TOPICS.downloadFailed,
      `${API_GROUP_ID}-${KAFKA_TOPICS.downloadFailed}`,
      (event) => this.onDownloadFailed(event),
    );
    this.kafka.subscribe<AnalysisProgress>(
      KAFKA_TOPICS.analysisProgress,
      `${API_GROUP_ID}-${KAFKA_TOPICS.analysisProgress}`,
      (event) => this.onAnalysisProgress(event),
    );
    this.kafka.subscribe<AnalysisCompleted>(
      KAFKA_TOPICS.analysisCompleted,
      `${API_GROUP_ID}-${KAFKA_TOPICS.analysisCompleted}`,
      (event) => this.onAnalysisCompleted(event),
    );
    this.kafka.subscribe<AnalysisFailed>(
      KAFKA_TOPICS.analysisFailed,
      `${API_GROUP_ID}-${KAFKA_TOPICS.analysisFailed}`,
      (event) => this.onAnalysisFailed(event),
    );
    this.kafka.subscribe<AnalysisProgress>(
      KAFKA_TOPICS.vectorAnalysisProgress,
      `${API_GROUP_ID}-${KAFKA_TOPICS.vectorAnalysisProgress}`,
      (event) => this.onVectorAnalysisProgress(event),
    );
    this.kafka.subscribe<VectorAnalysisCompleted>(
      KAFKA_TOPICS.vectorAnalysisCompleted,
      `${API_GROUP_ID}-${KAFKA_TOPICS.vectorAnalysisCompleted}`,
      (event) => this.onVectorAnalysisCompleted(event),
    );
    this.kafka.subscribe<AnalysisFailed>(
      KAFKA_TOPICS.vectorAnalysisFailed,
      `${API_GROUP_ID}-${KAFKA_TOPICS.vectorAnalysisFailed}`,
      (event) => this.onVectorAnalysisFailed(event),
    );
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.recover();
  }

  async getAnalysisState(
    type: AnalysisKind,
    trackId: string,
    runId: string,
  ): Promise<{ shouldRun: boolean }> {
    const track = await this.prisma.track.findUnique({
      where: { id: trackId },
    });
    if (type === 'genre') {
      return {
        shouldRun: Boolean(
          track &&
            track.status === 'ANALYZING' &&
            track.analysisRunId === runId,
        ),
      };
    }
    if (type === 'text') {
      return {
        shouldRun: Boolean(
          track &&
            (track.textAnalysisStatus === 'QUEUED' ||
              track.textAnalysisStatus === 'RUNNING') &&
            track.textAnalysisRunId === runId,
        ),
      };
    }
    return {
      shouldRun: Boolean(
        track &&
          (track.vectorAnalysisStatus === 'QUEUED' ||
            track.vectorAnalysisStatus === 'RUNNING') &&
          track.vectorAnalysisRunId === runId,
      ),
    };
  }

  async stopTrackGenre(track: Track): Promise<Track> {
    if (track.status === 'STOPPED') return track;
    if (track.status !== 'ANALYZING' && track.status !== 'DOWNLOADED') {
      throw new BadRequestException('Анализ жанра не запущен');
    }
    const previousRunId = track.analysisRunId;
    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data: {
        status: 'STOPPED',
        analysisProgress: 0,
        analysisStage: 'Остановлено',
        analysisError: null,
        analysisRunId: null,
      },
    });
    await this.cancelWorkerJob('genre', track.id, previousRunId);
    await this.library.broadcastTrack(updated);
    await this.library.broadcast();
    return updated;
  }

  async startTrackGenre(track: Track): Promise<Track> {
    if (track.status === 'ANALYZING' || track.status === 'COMPLETED') {
      return track;
    }
    if (!track.s3Key) {
      throw new BadRequestException('Аудио ещё не скачано');
    }
    return this.enqueueAnalysis(track);
  }

  async resetTrackGenre(track: Track): Promise<Track> {
    if (!track.s3Key) {
      throw new BadRequestException('Аудио ещё не скачано');
    }
    const previousRunId = track.analysisRunId;
    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data: {
        status: 'DOWNLOADED',
        analysisProgress: 0,
        analysisStage: 'Queued',
        analysisError: null,
        analysisRunId: null,
        genres: Prisma.JsonNull,
        analysisPayload: Prisma.JsonNull,
        processingTimeMs: null,
        analyzedAt: null,
      },
    });
    await this.cancelWorkerJob('genre', track.id, previousRunId);
    await this.library.broadcastTrack(updated);
    await this.library.broadcast();
    return updated;
  }

  async stopTrackText(track: Track): Promise<Track> {
    if (track.textAnalysisStatus === 'STOPPED') return track;
    if (
      track.textAnalysisStatus !== 'QUEUED' &&
      track.textAnalysisStatus !== 'RUNNING'
    ) {
      throw new BadRequestException('Анализ текста не запущен');
    }
    const previousRunId = track.textAnalysisRunId;
    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data: {
        textAnalysisStatus: 'STOPPED',
        textAnalysisProgress: 0,
        textAnalysisStage: 'Остановлено',
        textAnalysisError: null,
        textAnalysisRunId: null,
      },
    });
    await this.cancelWorkerJob('text', track.id, previousRunId);
    await this.library.broadcastTrack(updated);
    await this.library.broadcast();
    return updated;
  }

  async startTrackText(track: Track): Promise<Track> {
    if (
      track.textAnalysisStatus === 'QUEUED' ||
      track.textAnalysisStatus === 'RUNNING' ||
      track.textAnalysisStatus === 'COMPLETED'
    ) {
      return track;
    }
    if (!track.s3Key) {
      throw new BadRequestException('Аудио ещё не скачано');
    }
    return (await this.enqueueTextAnalysis(track)) ?? track;
  }

  async resetTrackText(track: Track): Promise<Track> {
    const previousRunId = track.textAnalysisRunId;
    const previousS3Key = track.textAnalysisS3Key;
    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data: {
        textAnalysisStatus: 'NOT_STARTED',
        textAnalysisProgress: 0,
        textAnalysisStage: 'Queued',
        textAnalysisS3Key: null,
        textAnalysisError: null,
        textAnalysisRunId: null,
        textAnalysisProcessingTimeMs: null,
        textAnalyzedAt: null,
      },
    });
    await this.cancelWorkerJob('text', track.id, previousRunId);
    if (previousS3Key) {
      try {
        await this.s3.delete(previousS3Key);
      } catch (error) {
        this.logger.warn(
          `Could not remove text analysis result ${previousS3Key}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
    await this.library.broadcastTrack(updated);
    await this.library.broadcast();
    return updated;
  }

  async stopTrackVector(track: Track): Promise<Track> {
    if (track.vectorAnalysisStatus === 'STOPPED') return track;
    if (
      track.vectorAnalysisStatus !== 'QUEUED' &&
      track.vectorAnalysisStatus !== 'RUNNING'
    ) {
      throw new BadRequestException('Анализ векторного представления не запущен');
    }
    const previousRunId = track.vectorAnalysisRunId;
    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data: {
        vectorAnalysisStatus: 'STOPPED',
        vectorAnalysisProgress: 0,
        vectorAnalysisStage: 'Остановлено',
        vectorAnalysisError: null,
        vectorAnalysisRunId: null,
      },
    });
    await this.cancelWorkerJob('vector', track.id, previousRunId);
    await this.library.broadcastTrack(updated);
    await this.library.broadcast();
    return updated;
  }

  async startTrackVector(track: Track): Promise<Track> {
    if (
      track.vectorAnalysisStatus === 'QUEUED' ||
      track.vectorAnalysisStatus === 'RUNNING' ||
      track.vectorAnalysisStatus === 'COMPLETED'
    ) {
      return track;
    }
    if (!track.s3Key) {
      throw new BadRequestException('Аудио ещё не скачано');
    }
    return (await this.enqueueVectorAnalysis(track)) ?? track;
  }

  async resetTrackVector(track: Track): Promise<Track> {
    const previousRunId = track.vectorAnalysisRunId;
    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data: {
        vectorAnalysisStatus: 'NOT_STARTED',
        vectorAnalysisProgress: 0,
        vectorAnalysisStage: 'Queued',
        vectorAnalysisError: null,
        vectorAnalysisRunId: null,
        vectorAnalysisProcessingTimeMs: null,
        vectorAnalyzedAt: null,
        vectorEmbedding: Prisma.JsonNull,
      },
    });
    await this.cancelWorkerJob('vector', track.id, previousRunId);
    await this.library.broadcastTrack(updated);
    await this.library.broadcast();
    return updated;
  }

  async enqueueDownload(
    track: Track,
    notify = true,
  ): Promise<Track> {
    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data: {
        status: 'QUEUED',
        downloadProgress: 0,
        downloadError: null,
        analysisProgress: 0,
        analysisStage: 'Queued',
        analysisError: null,
        analysisRunId: null,
        processingStartedAt: new Date(),
      },
    });
    const published = await this.publishDownloadJob(updated);
    if (!published) {
      const failed = await this.failTrack(
        updated.id,
        'Could not enqueue download',
        'downloadError',
      );
      return failed ?? updated;
    }
    if (notify) await this.library.broadcast();
    return updated;
  }

  async enqueueAnalysis(
    track: Track,
    notify = true,
  ): Promise<Track> {
    if (!track.s3Key) {
      const failed = await this.failTrack(
        track.id,
        'Downloaded audio is missing',
      );
      return failed ?? track;
    }
    const runId = randomUUID();
    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data: {
        status: 'ANALYZING',
        analysisProgress: 0,
        analysisStage: 'Queued for analysis',
        analysisError: null,
        analysisRunId: runId,
        genres: Prisma.JsonNull,
        analysisPayload: Prisma.JsonNull,
        processingStartedAt: new Date(),
      },
    });
    const job: AnalysisJob = {
      trackId: updated.id,
      deezerId: updated.deezerId,
      s3Key: updated.s3Key!,
      duration: updated.duration ?? 0,
      runId,
    };
    try {
      await this.kafka.publish(KAFKA_TOPICS.analysisJobs, updated.id, job);
    } catch (error) {
      this.logger.error(
        `Could not enqueue analysis for ${updated.id}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      await this.failTrack(updated.id, 'Could not enqueue analysis');
      return (await this.prisma.track.findUnique({
        where: { id: updated.id },
      })) ?? updated;
    }
    if (notify) await this.library.broadcast();
    return updated;
  }

  async retry(track: Track): Promise<Track> {
    if (track.s3Key) {
      return this.enqueueAnalysis(track);
    }
    return this.enqueueDownload(track);
  }

  private async recover(): Promise<void> {
    const tracks = await this.prisma.track.findMany({
      where: {
        status: { in: ['QUEUED', 'DOWNLOADING', 'DOWNLOADED', 'ANALYZING'] },
      },
    });
    const now = Date.now();
    let recovered = 0;
    for (const track of tracks ?? []) {
      const stale = now - track.updatedAt.getTime() > STALE_JOB_MS;
      if (
        track.status === 'ANALYZING' &&
        track.genres !== null &&
        track.analysisPayload !== null
      ) {
        await this.prisma.track.update({
          where: { id: track.id },
          data: {
            status: 'COMPLETED',
            analysisProgress: 100,
            analysisStage: 'Completed',
            analysisError: null,
            analysisRunId: null,
            analyzedAt: track.analyzedAt ?? new Date(),
          },
        });
        recovered += 1;
      } else if (track.status === 'QUEUED') {
        if (track.s3Key) {
          await this.startAutoAnalyses(track, false);
          recovered += 1;
        } else if (await this.publishDownloadJob(track)) {
          recovered += 1;
        } else {
          this.logger.warn(`Could not re-enqueue queued track ${track.id}`);
        }
      } else if (track.status === 'DOWNLOADING' && stale) {
        await this.enqueueDownload(track, false);
        recovered += 1;
      } else if (track.status === 'DOWNLOADED') {
        if (track.s3Key) {
          await this.startAutoAnalyses(track, false);
        } else {
          await this.enqueueDownload(track, false);
        }
        recovered += 1;
      } else if (track.status === 'ANALYZING' && stale) {
        await this.enqueueAnalysis(track, false);
        recovered += 1;
      }
    }
    const staleVector = await this.prisma.track.findMany({
      where: { vectorAnalysisStatus: { in: ['QUEUED', 'RUNNING'] } },
    });
    for (const track of staleVector ?? []) {
      if (!track.s3Key) continue;
      if (now - track.updatedAt.getTime() <= STALE_JOB_MS) continue;
      await this.enqueueVectorAnalysis(track, false);
      recovered += 1;
    }
    if (recovered > 0) {
      this.logger.log(`Recovered ${recovered} queued track(s)`);
      await this.library.broadcast();
    }
  }

  private async publishDownloadJob(track: Track): Promise<boolean> {
    const job: DownloadJob = {
      trackId: track.id,
      deezerId: track.deezerId,
      title: track.title,
      artist: track.artistName ?? '',
    };
    try {
      await this.kafka.publish(KAFKA_TOPICS.downloadJobs, track.id, job);
      return true;
    } catch (error) {
      this.logger.error(
        `Could not enqueue download for ${track.id}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return false;
    }
  }

  private async onDownloadProgress(event: DownloadProgress): Promise<void> {
    const track = await this.prisma.track.findUnique({
      where: { id: event.trackId },
    });
    if (!track) return;
    if (track.status !== 'QUEUED' && track.status !== 'DOWNLOADING') return;
    const percent = Math.max(0, Math.min(100, Math.round(event.percent)));
    if (track.status === 'DOWNLOADING' && track.downloadProgress === percent) {
      return;
    }
    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data: {
        status: 'DOWNLOADING',
        downloadProgress: percent,
        downloadError: null,
      },
    });
    await this.library.broadcastTrack(updated);
  }

  private async onDownloadCompleted(event: DownloadCompleted): Promise<void> {
    const track = await this.prisma.track.findUnique({
      where: { id: event.trackId },
    });
    if (!track) {
      await this.removeSharedFile(event.filename);
      return;
    }
    if (
      track.status === 'COMPLETED' ||
      track.status === 'ANALYZING' ||
      track.status === 'STOPPED' ||
      (track.status === 'DOWNLOADED' && track.s3Key)
    ) {
      await this.removeSharedFile(event.filename);
      return;
    }
    try {
      const filePath = this.downloads.resolveFile(event.filename);
      const info = await stat(filePath);
      if (info.size === 0) throw new Error('Downloaded track file is empty');
      const filename = basename(event.filename);
      const s3Key = `tracks/${track.deezerId}/${filename}`;
      await this.s3.upload(
        s3Key,
        createReadStream(filePath),
        this.audioContentType(filename),
      );
      await rm(filePath, { force: true }).catch(() => undefined);
      const updated = await this.prisma.track.update({
        where: { id: track.id },
        data: {
          s3Key,
          status: 'DOWNLOADED',
          downloadProgress: 100,
          downloadError: null,
          downloadedAt: new Date(),
        },
      });
      await this.library.broadcastTrack(updated);
      await this.startAutoAnalyses(updated);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not store downloaded track';
      this.logger.error(
        `Download completion failed for ${track.id}: ${message}`,
        error instanceof Error ? error.stack : undefined,
      );
      await this.failTrack(track.id, message, 'downloadError');
    }
  }

  private async onDownloadFailed(event: DownloadFailed): Promise<void> {
    await this.failTrack(event.trackId, event.error, 'downloadError');
  }

  async startAutoAnalyses(
    track: Track,
    notify = true,
  ): Promise<void> {
    if (!track.s3Key) return;
    const textNotStarted =
      !track.textAnalysisStatus || track.textAnalysisStatus === 'NOT_STARTED';
    const [autoGenre, autoText] = await Promise.all([
      this.flags.isEnabled('auto_start_genre_analysis'),
      this.flags.isEnabled('auto_start_text_analysis'),
    ]);
    if (autoGenre) {
      await this.enqueueAnalysis(track, false);
    } else {
      await this.prisma.track.update({
        where: { id: track.id },
        data: {
          status: 'STOPPED',
          analysisProgress: 0,
          analysisStage: 'Не запущен',
          analysisError: null,
          analysisRunId: null,
        },
      });
    }
    if (textNotStarted) {
      if (autoText) {
        await this.enqueueTextAnalysis(track, false);
      } else {
        await this.prisma.track.update({
          where: { id: track.id },
          data: {
            textAnalysisStatus: 'STOPPED',
            textAnalysisProgress: 0,
            textAnalysisStage: 'Не запущен',
            textAnalysisError: null,
            textAnalysisRunId: null,
          },
        });
      }
    }
    if (notify) await this.library.broadcast();
  }

  private async onAnalysisProgress(event: AnalysisProgress): Promise<void> {
    const track = await this.prisma.track.findUnique({
      where: { id: event.trackId },
    });
    if (!track) return;
    if (!event.runId || track.analysisRunId !== event.runId) return;
    if (track.status !== 'ANALYZING' && track.status !== 'DOWNLOADED') return;
    if (track.genres !== null && track.analysisPayload !== null) {
      const reconciled = await this.prisma.track.updateMany({
        where: {
          id: track.id,
          status: { in: ['ANALYZING', 'DOWNLOADED'] },
          analysisRunId: event.runId,
        },
        data: {
          status: 'COMPLETED',
          analysisProgress: 100,
          analysisStage: 'Completed',
          analysisError: null,
          analysisRunId: null,
        },
      });
      if (reconciled.count === 0) return;
      const completed = await this.prisma.track.findUnique({
        where: { id: track.id },
      });
      if (!completed) return;
      await this.library.broadcastTrack(completed);
      return;
    }
    const percent = Math.max(0, Math.min(100, Math.round(event.percent)));
    if (
      track.status === 'ANALYZING' &&
      track.analysisProgress === percent &&
      track.analysisStage === event.stage
    ) {
      return;
    }
    const updatedCount = await this.prisma.track.updateMany({
      where: {
        id: track.id,
        status: { in: ['ANALYZING', 'DOWNLOADED'] },
        analysisRunId: event.runId,
      },
      data: {
        status: 'ANALYZING',
        analysisProgress: percent,
        analysisStage: event.stage,
        analysisError: null,
      },
    });
    if (updatedCount.count === 0) return;
    const updated = await this.prisma.track.findUnique({
      where: { id: track.id },
    });
    if (!updated) return;
    await this.library.broadcastTrack(updated);
  }

  private async onAnalysisCompleted(event: AnalysisCompleted): Promise<void> {
    const track = await this.prisma.track.findUnique({
      where: { id: event.trackId },
    });
    if (!track) return;
    if (!event.runId || track.analysisRunId !== event.runId) return;
    if (track.status !== 'ANALYZING' && track.status !== 'DOWNLOADED') return;
    const updatedCount = await this.prisma.track.updateMany({
      where: {
        id: track.id,
        status: { in: ['ANALYZING', 'DOWNLOADED'] },
        analysisRunId: event.runId,
      },
      data: {
        status: 'COMPLETED',
        analysisProgress: 100,
        analysisStage: 'Completed',
        analysisError: null,
        analysisRunId: null,
        genres: jsonValue(event.genres),
        analysisPayload: jsonValue(event.payload),
        processingTimeMs: event.processingTimeMs,
        analyzedAt: new Date(),
      },
    });
    if (updatedCount.count === 0) return;
    const completed = await this.prisma.track.findUnique({
      where: { id: track.id },
    });
    if (!completed) return;
    await this.library.broadcastTrack(completed);
    await this.library.broadcast();
    const textNotStarted =
      !completed.textAnalysisStatus ||
      completed.textAnalysisStatus === 'NOT_STARTED';
    if (
      textNotStarted &&
      (await this.flags.isEnabled('auto_start_text_analysis'))
    ) {
      await this.enqueueTextAnalysis(completed);
    }
    const vectorNotStarted =
      !completed.vectorAnalysisStatus ||
      completed.vectorAnalysisStatus === 'NOT_STARTED';
    if (vectorNotStarted) {
      if (await this.flags.isEnabled('auto_start_vector_analysis')) {
        await this.enqueueVectorAnalysis(completed);
      } else {
        await this.prisma.track.update({
          where: { id: completed.id },
          data: {
            vectorAnalysisStatus: 'STOPPED',
            vectorAnalysisProgress: 0,
            vectorAnalysisStage: 'Не запущен',
            vectorAnalysisError: null,
            vectorAnalysisRunId: null,
          },
        });
      }
    }
  }

  private async enqueueTextAnalysis(
    track: Track,
    notify = true,
  ): Promise<Track | null> {
    if (!track?.s3Key) return null;
    const runId = randomUUID();
    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data: {
        textAnalysisStatus: 'QUEUED',
        textAnalysisProgress: 0,
        textAnalysisStage: 'Queued',
        textAnalysisError: null,
        textAnalysisRunId: runId,
        textAnalysisProcessingTimeMs: null,
        textAnalyzedAt: null,
      },
    });
    const job: TextAnalysisJob = {
      trackId: track.id,
      deezerId: track.deezerId,
      s3Key: track.s3Key,
      runId,
    };
    try {
      await this.kafka.publish(KAFKA_TOPICS.textAnalysisJobs, track.id, job);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not enqueue text analysis';
      const failed = await this.prisma.track.update({
        where: { id: track.id },
        data: {
          textAnalysisStatus: 'FAILED',
          textAnalysisStage: 'Failed',
          textAnalysisError: message,
          textAnalysisRunId: null,
        },
      });
      if (notify) await this.library.broadcastTrack(failed);
      return failed;
    }
    if (notify) await this.library.broadcastTrack(updated);
    return updated;
  }

  private async enqueueVectorAnalysis(
    track: Track,
    notify = true,
  ): Promise<Track | null> {
    if (!track?.s3Key) return null;
    const runId = randomUUID();
    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data: {
        vectorAnalysisStatus: 'QUEUED',
        vectorAnalysisProgress: 0,
        vectorAnalysisStage: 'Queued',
        vectorAnalysisError: null,
        vectorAnalysisRunId: runId,
        vectorAnalysisProcessingTimeMs: null,
        vectorAnalyzedAt: null,
        vectorEmbedding: Prisma.JsonNull,
      },
    });
    const job: VectorAnalysisJob = {
      trackId: track.id,
      deezerId: track.deezerId,
      s3Key: track.s3Key,
      runId,
    };
    try {
      await this.kafka.publish(KAFKA_TOPICS.vectorAnalysisJobs, track.id, job);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Could not enqueue vector analysis';
      const failed = await this.prisma.track.update({
        where: { id: track.id },
        data: {
          vectorAnalysisStatus: 'FAILED',
          vectorAnalysisStage: 'Failed',
          vectorAnalysisError: message,
          vectorAnalysisRunId: null,
        },
      });
      if (notify) await this.library.broadcastTrack(failed);
      return failed;
    }
    if (notify) await this.library.broadcastTrack(updated);
    return updated;
  }

  private async onVectorAnalysisProgress(
    event: AnalysisProgress,
  ): Promise<void> {
    const track = await this.prisma.track.findUnique({
      where: { id: event.trackId },
    });
    if (!track) return;
    if (!event.runId || track.vectorAnalysisRunId !== event.runId) return;
    if (
      track.vectorAnalysisStatus !== 'QUEUED' &&
      track.vectorAnalysisStatus !== 'RUNNING'
    ) {
      return;
    }
    const percent = Math.max(0, Math.min(100, Math.round(event.percent)));
    const updatedCount = await this.prisma.track.updateMany({
      where: {
        id: track.id,
        vectorAnalysisRunId: event.runId,
        vectorAnalysisStatus: { in: ['QUEUED', 'RUNNING'] },
      },
      data: {
        vectorAnalysisStatus: 'RUNNING',
        vectorAnalysisProgress: percent,
        vectorAnalysisStage: event.stage,
        vectorAnalysisError: null,
      },
    });
    if (updatedCount.count === 0) return;
    const updated = await this.prisma.track.findUnique({
      where: { id: track.id },
    });
    if (!updated) return;
    await this.library.broadcastTrack(updated);
  }

  private async onVectorAnalysisCompleted(
    event: VectorAnalysisCompleted,
  ): Promise<void> {
    const track = await this.prisma.track.findUnique({
      where: { id: event.trackId },
    });
    if (!track) return;
    if (!event.runId || track.vectorAnalysisRunId !== event.runId) return;
    if (
      track.vectorAnalysisStatus !== 'QUEUED' &&
      track.vectorAnalysisStatus !== 'RUNNING'
    ) {
      return;
    }
    const updatedCount = await this.prisma.track.updateMany({
      where: {
        id: track.id,
        vectorAnalysisRunId: event.runId,
        vectorAnalysisStatus: { in: ['QUEUED', 'RUNNING'] },
      },
      data: {
        vectorAnalysisStatus: 'COMPLETED',
        vectorAnalysisProgress: 100,
        vectorAnalysisStage: 'Completed',
        vectorAnalysisError: null,
        vectorAnalysisRunId: null,
        vectorAnalysisProcessingTimeMs: event.processingTimeMs,
        vectorAnalyzedAt: new Date(),
        vectorEmbedding: jsonValue(event.embedding),
      },
    });
    if (updatedCount.count === 0) return;
    const updated = await this.prisma.track.findUnique({
      where: { id: track.id },
    });
    if (!updated) return;
    await this.library.broadcastTrack(updated);
    await this.library.broadcast();
  }

  private async onVectorAnalysisFailed(event: AnalysisFailed): Promise<void> {
    const track = await this.prisma.track.findUnique({
      where: { id: event.trackId },
    });
    if (!track) return;
    if (!event.runId || track.vectorAnalysisRunId !== event.runId) return;
    if (
      track.vectorAnalysisStatus !== 'QUEUED' &&
      track.vectorAnalysisStatus !== 'RUNNING'
    ) {
      return;
    }
    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data: {
        vectorAnalysisStatus: 'FAILED',
        vectorAnalysisStage: 'Failed',
        vectorAnalysisError: event.error,
        vectorAnalysisRunId: null,
      },
    });
    await this.library.broadcastTrack(updated);
  }

  async updateTextAnalysisStatus(body: {
    trackId: string;
    status: string;
    runId?: string;
    s3Key?: string;
    error?: string;
    processingTimeMs?: number;
    progress?: number;
    stage?: string;
  }): Promise<void> {
    const track = await this.prisma.track.findUnique({
      where: { id: body.trackId },
    });
    if (!track) return;
    if (!body.runId || track.textAnalysisRunId !== body.runId) return;
    if (track.textAnalysisStatus === 'STOPPED') return;
    const status = body.status === 'COMPLETED'
      ? 'COMPLETED'
      : body.status === 'FAILED'
        ? 'FAILED'
        : 'RUNNING';
    const updatedCount = await this.prisma.track.updateMany({
      where: {
        id: track.id,
        textAnalysisRunId: body.runId,
        textAnalysisStatus: { not: 'STOPPED' },
      },
      data: {
        textAnalysisStatus: status,
        textAnalysisProgress:
          body.status === 'COMPLETED'
            ? 100
            : Math.max(0, Math.min(100, body.progress ?? track.textAnalysisProgress)),
        textAnalysisStage:
          body.status === 'COMPLETED'
            ? 'Completed'
            : body.status === 'FAILED'
              ? 'Failed'
              : body.stage ?? track.textAnalysisStage,
        textAnalysisRunId:
          status === 'COMPLETED' || status === 'FAILED' ? null : body.runId,
        textAnalysisS3Key: body.s3Key ?? track.textAnalysisS3Key,
        textAnalysisError: body.error ?? null,
        textAnalysisProcessingTimeMs: body.processingTimeMs,
        ...(status === 'COMPLETED' ? { textAnalyzedAt: new Date() } : {}),
      },
    });
    if (updatedCount.count === 0) return;
    const updated = await this.prisma.track.findUnique({
      where: { id: track.id },
    });
    if (!updated) return;
    await this.library.broadcastTrack(updated);
    await this.library.broadcast();
  }

  private async onAnalysisFailed(event: AnalysisFailed): Promise<void> {
    const track = await this.prisma.track.findUnique({
      where: { id: event.trackId },
    });
    if (!track) return;
    if (!event.runId || track.analysisRunId !== event.runId) return;
    await this.failTrack(event.trackId, event.error, 'analysisError');
  }

  private async failTrack(
    trackId: string,
    message: string,
    field: 'downloadError' | 'analysisError' = 'analysisError',
  ): Promise<Track | null> {
    const existing = await this.prisma.track.findUnique({
      where: { id: trackId },
    });
    if (!existing || existing.status === 'COMPLETED' || existing.status === 'STOPPED') {
      return null;
    }
    const updated = await this.prisma.track.update({
      where: { id: trackId },
      data: {
        status: 'FAILED',
        [field]: message,
        ...(field === 'analysisError'
          ? { analysisStage: 'Failed', analysisRunId: null }
          : {}),
      },
    });
    await this.library.broadcast();
    return updated;
  }

  private async cancelWorkerJob(
    kind: AnalysisKind,
    trackId: string,
    runId?: string | null,
  ): Promise<void> {
    if (!runId) return;
    await this.controlWorker(kind, '/internal/control/cancel', {
      trackId,
      runId,
    });
  }

  private async controlWorker(
    kind: AnalysisKind,
    path: string,
    body: Record<string, unknown> = {},
  ): Promise<void> {
    const baseUrl =
      kind === 'genre'
        ? this.genreAnalysisUrl
        : kind === 'text'
          ? this.textAnalysisUrl
          : this.vectorAnalysisUrl;
    try {
      const response = await fetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.INTERNAL_SERVICE_TOKEN
            ? { 'x-internal-token': process.env.INTERNAL_SERVICE_TOKEN }
            : {}),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(WORKER_TIMEOUT_MS),
      });
      if (!response.ok) {
        this.logger.warn(
          `Worker control ${kind}${path} returned HTTP ${response.status}`,
        );
      }
    } catch (error) {
      this.logger.warn(
        `Could not send control to ${kind} worker (${path}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async removeSharedFile(filename: string): Promise<void> {
    try {
      const filePath = this.downloads.resolveFile(filename);
      await rm(filePath, { force: true });
    } catch {
      // The shared file may already be gone.
    }
  }

  private audioContentType(filename: string): string {
    switch (extname(filename).toLowerCase()) {
      case '.mp3':
        return 'audio/mpeg';
      case '.m4a':
        return 'audio/mp4';
      case '.ogg':
        return 'audio/ogg';
      case '.opus':
        return 'audio/opus';
      case '.flac':
        return 'audio/flac';
      case '.wav':
        return 'audio/wav';
      default:
        return 'application/octet-stream';
    }
  }
}
