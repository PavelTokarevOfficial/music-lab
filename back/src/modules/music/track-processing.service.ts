import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleInit,
} from '@nestjs/common';
import type { FavoriteTrack } from '@prisma/client';
import { Prisma } from '@prisma/client';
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
} from '../../infrastructure/kafka/kafka.topics.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { S3Service } from '../../infrastructure/s3/s3.service.js';
import { DownloadsService } from '../downloads/downloads.service.js';
import { jsonValue, MusicLibraryService } from './music-library.service.js';

const API_GROUP_ID = process.env.API_KAFKA_GROUP_ID ?? 'music-lab-api';
const STALE_JOB_MS = Number(process.env.STALE_JOB_MS ?? 15 * 60 * 1000);

@Injectable()
export class TrackProcessingService
  implements OnModuleInit, OnApplicationBootstrap
{
  private readonly logger = new Logger(TrackProcessingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
    private readonly kafka: KafkaService,
    private readonly downloads: DownloadsService,
    private readonly library: MusicLibraryService,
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
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.recover();
  }

  async enqueueDownload(
    track: FavoriteTrack,
    notify = true,
  ): Promise<FavoriteTrack> {
    const updated = await this.prisma.favoriteTrack.update({
      where: { id: track.id },
      data: {
        status: 'QUEUED',
        downloadProgress: 0,
        downloadError: null,
        analysisProgress: 0,
        analysisStage: 'Queued',
        analysisError: null,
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
    track: FavoriteTrack,
    notify = true,
  ): Promise<FavoriteTrack> {
    if (!track.s3Key) {
      const failed = await this.failTrack(
        track.id,
        'Downloaded audio is missing',
      );
      return failed ?? track;
    }
    const updated = await this.prisma.favoriteTrack.update({
      where: { id: track.id },
      data: {
        status: 'ANALYZING',
        analysisProgress: 0,
        analysisStage: 'Queued for analysis',
        analysisError: null,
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
      return (await this.prisma.favoriteTrack.findUnique({
        where: { id: updated.id },
      })) ?? updated;
    }
    if (notify) await this.library.broadcast();
    return updated;
  }

  async retry(track: FavoriteTrack): Promise<FavoriteTrack> {
    if (track.s3Key) {
      return this.enqueueAnalysis(track);
    }
    return this.enqueueDownload(track);
  }

  private async recover(): Promise<void> {
    const tracks = await this.prisma.favoriteTrack.findMany({
      where: {
        status: { in: ['QUEUED', 'DOWNLOADING', 'DOWNLOADED', 'ANALYZING'] },
      },
    });
    if (!tracks.length) return;
    const now = Date.now();
    let recovered = 0;
    for (const track of tracks) {
      const stale = now - track.updatedAt.getTime() > STALE_JOB_MS;
      if (
        track.status === 'ANALYZING' &&
        track.genres !== null &&
        track.analysisPayload !== null
      ) {
        const completed = await this.prisma.favoriteTrack.update({
          where: { id: track.id },
          data: {
            status: 'COMPLETED',
            analysisProgress: 100,
            analysisStage: 'Completed',
            analysisError: null,
            analyzedAt: track.analyzedAt ?? new Date(),
          },
        });
        recovered += 1;
      } else if (track.status === 'QUEUED') {
        if (track.s3Key) {
          await this.enqueueAnalysis(track, false);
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
          await this.enqueueAnalysis(track, false);
        } else {
          await this.enqueueDownload(track, false);
        }
        recovered += 1;
      } else if (track.status === 'ANALYZING' && stale) {
        await this.enqueueAnalysis(track, false);
        recovered += 1;
      }
    }
    if (recovered > 0) {
      this.logger.log(`Recovered ${recovered} queued track(s)`);
      await this.library.broadcast();
    }
  }

  private async publishDownloadJob(track: FavoriteTrack): Promise<boolean> {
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
    const track = await this.prisma.favoriteTrack.findUnique({
      where: { id: event.trackId },
    });
    if (!track) return;
    if (track.status !== 'QUEUED' && track.status !== 'DOWNLOADING') return;
    const percent = Math.max(0, Math.min(100, Math.round(event.percent)));
    if (track.status === 'DOWNLOADING' && track.downloadProgress === percent) {
      return;
    }
    const updated = await this.prisma.favoriteTrack.update({
      where: { id: track.id },
      data: {
        status: 'DOWNLOADING',
        downloadProgress: percent,
        downloadError: null,
      },
    });
    this.library.broadcastTrack(updated);
  }

  private async onDownloadCompleted(event: DownloadCompleted): Promise<void> {
    const track = await this.prisma.favoriteTrack.findUnique({
      where: { id: event.trackId },
    });
    if (!track) {
      await this.removeSharedFile(event.filename);
      return;
    }
    if (
      track.status === 'COMPLETED' ||
      track.status === 'ANALYZING' ||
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
      const updated = await this.prisma.favoriteTrack.update({
        where: { id: track.id },
        data: {
          s3Key,
          status: 'DOWNLOADED',
          downloadProgress: 100,
          downloadError: null,
          downloadedAt: new Date(),
        },
      });
      this.library.broadcastTrack(updated);
      await this.enqueueAnalysis(updated);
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

  private async onAnalysisProgress(event: AnalysisProgress): Promise<void> {
    const track = await this.prisma.favoriteTrack.findUnique({
      where: { id: event.trackId },
    });
    if (!track) return;
    if (track.status !== 'ANALYZING' && track.status !== 'DOWNLOADED') return;
    if (track.genres !== null && track.analysisPayload !== null) {
      const completed = await this.prisma.favoriteTrack.update({
        where: { id: track.id },
        data: {
          status: 'COMPLETED',
          analysisProgress: 100,
          analysisStage: 'Completed',
          analysisError: null,
        },
      });
      this.library.broadcastTrack(completed);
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
    const updatedCount = await this.prisma.favoriteTrack.updateMany({
      where: {
        id: track.id,
        status: { in: ['ANALYZING', 'DOWNLOADED'] },
      },
      data: {
        status: 'ANALYZING',
        analysisProgress: percent,
        analysisStage: event.stage,
        analysisError: null,
      },
    });
    if (updatedCount.count === 0) return;
    const updated = await this.prisma.favoriteTrack.findUnique({
      where: { id: track.id },
    });
    if (!updated) return;
    this.library.broadcastTrack(updated);
  }

  private async onAnalysisCompleted(event: AnalysisCompleted): Promise<void> {
    const track = await this.prisma.favoriteTrack.findUnique({
      where: { id: event.trackId },
    });
    if (!track) return;
    const completed = await this.prisma.favoriteTrack.update({
      where: { id: track.id },
      data: {
        status: 'COMPLETED',
        analysisProgress: 100,
        analysisStage: 'Completed',
        analysisError: null,
        genres: jsonValue(event.genres),
        analysisPayload: jsonValue(event.payload),
        processingTimeMs: event.processingTimeMs,
        analyzedAt: new Date(),
      },
    });
    this.library.broadcastTrack(completed);
    await this.library.broadcast();
    await this.enqueueTextAnalysis(completed);
  }

  private async enqueueTextAnalysis(track: FavoriteTrack): Promise<void> {
    if (!track?.s3Key) return;
    await this.prisma.favoriteTrack.update({
      where: { id: track.id },
      data: {
        textAnalysisStatus: 'QUEUED',
        textAnalysisProgress: 0,
        textAnalysisStage: 'Queued',
        textAnalysisError: null,
      },
    });
    const job: TextAnalysisJob = {
      trackId: track.id,
      deezerId: track.deezerId,
      s3Key: track.s3Key,
    };
    await this.kafka.publish(KAFKA_TOPICS.textAnalysisJobs, track.id, job);
  }

  async updateTextAnalysisStatus(body: {
    trackId: string;
    status: string;
    s3Key?: string;
    error?: string;
    processingTimeMs?: number;
    progress?: number;
    stage?: string;
  }): Promise<void> {
    const track = await this.prisma.favoriteTrack.findUnique({
      where: { id: body.trackId },
    });
    if (!track) return;
    const status = body.status === 'COMPLETED'
      ? 'COMPLETED'
      : body.status === 'FAILED'
        ? 'FAILED'
        : 'RUNNING';
    const updated = await this.prisma.favoriteTrack.update({
      where: { id: track.id },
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
        textAnalysisS3Key: body.s3Key ?? track.textAnalysisS3Key,
        textAnalysisError: body.error ?? null,
        textAnalysisProcessingTimeMs: body.processingTimeMs,
      },
    });
    this.library.broadcastTrack(updated);
    await this.library.broadcast();
  }

  private async onAnalysisFailed(event: AnalysisFailed): Promise<void> {
    await this.failTrack(event.trackId, event.error, 'analysisError');
  }

  private async failTrack(
    trackId: string,
    message: string,
    field: 'downloadError' | 'analysisError' = 'analysisError',
  ): Promise<FavoriteTrack | null> {
    const existing = await this.prisma.favoriteTrack.findUnique({
      where: { id: trackId },
    });
    if (!existing || existing.status === 'COMPLETED') return null;
    const updated = await this.prisma.favoriteTrack.update({
      where: { id: trackId },
      data: {
        status: 'FAILED',
        [field]: message,
        ...(field === 'analysisError'
          ? { analysisStage: 'Failed' }
          : {}),
      },
    });
    await this.library.broadcast();
    return updated;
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
