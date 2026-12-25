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
  albumDeezerId: string | null;
};

export interface PagedResult<T> {
  items: T[];
  index: number;
  limit: number;
  hasMore: boolean;
}

export interface LibraryAlbum {
  id: string;
  title: string;
  artistName: string | null;
  artistDeezerId: string | null;
  coverMedium: string | null;
  coverBig: string | null;
  trackCount: number;
}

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
    const [artists, tracks, playlists, queue] = await Promise.all([
      this.prisma.favoriteArtist.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.favoriteTrack.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.favoritePlaylist.findMany({ orderBy: { createdAt: 'desc' } }),
      this.getQueueStats(),
    ]);
    return {
      artists,
      tracks: tracks.map((track) => this.toPublicTrack(track)),
      playlists,
      queue,
    };
  }

  async listTracks(index: number, limit: number): Promise<PagedResult<PublicFavoriteTrack>> {
    const tracks = await this.prisma.favoriteTrack.findMany({
      orderBy: { createdAt: 'desc' },
      skip: index,
      take: limit + 1,
    });
    return {
      items: tracks.slice(0, limit).map((track) => this.toPublicTrack(track)),
      index,
      limit,
      hasMore: tracks.length > limit,
    };
  }

  async listArtists(index: number, limit: number): Promise<PagedResult<Record<string, unknown>>> {
    const artists = await this.prisma.favoriteArtist.findMany({
      orderBy: { createdAt: 'desc' },
      skip: index,
      take: limit + 1,
    });
    return {
      items: artists.slice(0, limit) as unknown as Array<Record<string, unknown>>,
      index,
      limit,
      hasMore: artists.length > limit,
    };
  }

  async listAlbums(index: number, limit: number): Promise<PagedResult<LibraryAlbum>> {
    const tracks = await this.prisma.favoriteTrack.findMany({
      orderBy: { createdAt: 'desc' },
    });
    const albums = this.buildAlbums(tracks);
    return {
      items: albums.slice(index, index + limit),
      index,
      limit,
      hasMore: albums.length > index + limit,
    };
  }

  async getAlbum(albumId: string): Promise<{ album: LibraryAlbum; tracks: PublicFavoriteTrack[] } | null> {
    const tracks = await this.prisma.favoriteTrack.findMany({
      orderBy: { createdAt: 'desc' },
    });
    const matching = tracks.filter((track) => this.albumIdForTrack(track) === albumId);
    if (!matching.length) return null;
    const album = this.buildAlbums(matching)[0]!;
    return {
      album,
      tracks: matching.map((track) => this.toPublicTrack(track)),
    };
  }

  async listPlaylists(index: number, limit: number): Promise<PagedResult<Record<string, unknown>>> {
    const playlists = await this.prisma.favoritePlaylist.findMany({
      orderBy: { createdAt: 'desc' },
      skip: index,
      take: limit + 1,
    });
    return {
      items: playlists.slice(0, limit) as unknown as Array<Record<string, unknown>>,
      index,
      limit,
      hasMore: playlists.length > limit,
    };
  }

  async getPlaylist(deezerId: string) {
    return this.prisma.favoritePlaylist.findUnique({ where: { deezerId } });
  }

  private buildAlbums(tracks: FavoriteTrack[]): LibraryAlbum[] {
    const albums = new Map<string, LibraryAlbum>();
    for (const track of tracks) {
      if (!track.albumTitle) continue;
      const id = this.albumIdForTrack(track);
      const existing = albums.get(id);
      if (existing) {
        existing.trackCount += 1;
        continue;
      }
      albums.set(id, {
        id,
        title: track.albumTitle,
        artistName: track.artistName,
        artistDeezerId: track.artistDeezerId,
        coverMedium: track.albumCoverMedium ?? track.albumCover,
        coverBig: track.albumCoverBig ?? track.albumCoverMedium ?? track.albumCover,
        trackCount: 1,
      });
    }
    return [...albums.values()];
  }

  private albumDeezerIdForTrack(track: FavoriteTrack): string | null {
    const metadata = track.metadata as Record<string, unknown> | null;
    const album = metadata?.album as Record<string, unknown> | undefined;
    const rawId = album?.id;
    if (typeof rawId === 'number') return String(rawId);
    if (typeof rawId === 'string' && /^\d+$/.test(rawId)) return rawId;
    return null;
  }

  private albumIdForTrack(track: FavoriteTrack): string {
    const albumDeezerId = this.albumDeezerIdForTrack(track);
    if (albumDeezerId) return albumDeezerId;
    const key = `${track.albumTitle ?? ''}\u0000${track.artistName ?? ''}`;
    return `local-${Buffer.from(key).toString('base64url')}`;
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
      albumDeezerId: this.albumDeezerIdForTrack(track),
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
