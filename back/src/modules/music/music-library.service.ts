import { Injectable } from '@nestjs/common';
import { Prisma, type FavoriteTrack } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { S3Service } from '../../infrastructure/s3/s3.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';

export interface QueueStats {
  total: number;
  queued: number;
  downloading: number;
  downloaded: number;
  analyzing: number;
  completed: number;
  failed: number;
  stopped: number;
}

export type PublicFavoriteTrack = FavoriteTrack & {
  publicUrl: string | null;
  publicTextAnalysisUrl: string | null;
};

@Injectable()
export class MusicLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
    private readonly realtime: RealtimeGateway,
  ) {}

  async getFavorites() {
    await this.reconcileTrackArtistLinks();
    return this.listFavorites();
  }

  private async listFavorites() {
    const [artists, tracks, queue] = await Promise.all([
      this.prisma.favoriteArtist.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.favoriteTrack.findMany({ orderBy: { createdAt: 'desc' } }),
      this.getQueueStats(),
    ]);
    return {
      artists,
      tracks: tracks.map((track) => this.toPublicTrack(track)),
      queue,
    };
  }

  async getTracksForArtist(deezerId: string): Promise<PublicFavoriteTrack[]> {
    const tracks = await this.prisma.favoriteTrack.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return tracks
      .filter((track) => this.trackBelongsToArtist(track, deezerId))
      .map((track) => this.toPublicTrack(track));
  }

  async getQueueStats(): Promise<QueueStats> {
    const groups = await this.prisma.favoriteTrack.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    const stats: QueueStats = {
      total: 0,
      queued: 0,
      downloading: 0,
      downloaded: 0,
      analyzing: 0,
      completed: 0,
      failed: 0,
      stopped: 0,
    };
    for (const group of groups) {
      const count = group._count._all;
      stats.total += count;
      switch (group.status) {
        case 'QUEUED':
          stats.queued = count;
          break;
        case 'DOWNLOADING':
          stats.downloading = count;
          break;
        case 'DOWNLOADED':
          stats.downloaded = count;
          break;
        case 'ANALYZING':
          stats.analyzing = count;
          break;
        case 'COMPLETED':
          stats.completed = count;
          break;
        case 'FAILED':
          stats.failed = count;
          break;
        case 'STOPPED':
          stats.stopped = count;
          break;
      }
    }
    return stats;
  }

  toPublicTrack(track: FavoriteTrack): PublicFavoriteTrack {
    return {
      ...track,
      publicUrl: track.s3Key ? this.s3.publicUrl(track.s3Key) : null,
      publicTextAnalysisUrl: track.textAnalysisS3Key
        ? this.s3.publicUrl(track.textAnalysisS3Key)
        : null,
    };
  }

  async broadcast(): Promise<void> {
    const payload = await this.listFavorites();
    this.realtime.publish('music-updated', payload);
  }

  broadcastTrack(track: FavoriteTrack): void {
    this.realtime.emit('track-progress', this.toPublicTrack(track));
  }

  async reconcileTrackArtistLinks(): Promise<void> {
    const [artists, tracks] = await Promise.all([
      this.prisma.favoriteArtist.findMany({ select: { deezerId: true } }),
      this.prisma.favoriteTrack.findMany({
        where: { artistDeezerId: null },
        select: { id: true, metadata: true },
      }),
    ]);
    const artistIds = new Set(artists.map((artist) => artist.deezerId));
    const matchingTracks = tracks.filter((track) => {
      const metadata = track.metadata as Record<string, unknown> | null;
      const metadataArtist = metadata?.artist as Record<string, unknown> | undefined;
      return metadataArtist && artistIds.has(String(metadataArtist.id));
    });
    await Promise.all(
      matchingTracks.map(async (track) => {
        const metadata = track.metadata as Record<string, unknown>;
        const metadataArtist = metadata.artist as Record<string, unknown>;
        await this.prisma.favoriteTrack.update({
          where: { id: track.id },
          data: { artistDeezerId: String(metadataArtist.id) },
        });
      }),
    );
  }

  private trackBelongsToArtist(track: FavoriteTrack, deezerId: string): boolean {
    if (track.artistDeezerId === deezerId) return true;
    const metadata = track.metadata as Record<string, unknown> | null;
    const metadataArtist = metadata?.artist as Record<string, unknown> | undefined;
    return Boolean(metadataArtist && String(metadataArtist.id) === deezerId);
  }
}

export function jsonValue(
  value: unknown,
): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  if (value === null || value === undefined) return Prisma.JsonNull;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}
