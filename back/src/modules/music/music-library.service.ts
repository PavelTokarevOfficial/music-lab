import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Prisma, type Track } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { S3Service } from '../../infrastructure/s3/s3.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import {
  fetchTrackContributors,
  hasResolvedContributors,
  trackArtists,
  type TrackArtist,
} from './track-contributors.js';

export interface QueueStats {
  total: number;
  queued: number;
  downloading: number;
  downloaded: number;
  analyzing: number;
  completed: number;
  failed: number;
  stopped: number;
  remaining: number;
}

export type PublicFavoriteTrack = Omit<Track, 'vectorEmbedding'> & {
  publicUrl: string | null;
  publicTextAnalysisUrl: string | null;
  albumDeezerId: string | null;
  artists: TrackArtist[];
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
export class MusicLibraryService implements OnApplicationBootstrap {
  private readonly logger = new Logger(MusicLibraryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
    private readonly realtime: RealtimeGateway,
  ) {}

  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV === 'test') return;
    void this.backfillMissingTrackContributors().catch((error: unknown) => {
      this.logger.warn(`Track contributor backfill failed: ${String(error)}`);
    });
  }

  async getFavorites(userId: string) {
    await this.reconcileTrackArtistLinks();
    return this.listFavorites(userId);
  }

  private async listFavorites(userId: string) {
    const [artists, userTracks, playlists, queue] = await Promise.all([
      this.prisma.favoriteArtist.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.userTrack.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        include: { track: true },
      }),
      this.prisma.favoritePlaylist.findMany({ orderBy: { createdAt: 'desc' } }),
      this.getQueueStats(userId),
    ]);
    return {
      artists,
      tracks: userTracks.map((link) =>
        this.toPublicTrack(link.track, link.createdAt),
      ),
      playlists,
      queue,
    };
  }

  async listTracks(
    userId: string,
    index: number,
    limit: number,
  ): Promise<PagedResult<PublicFavoriteTrack>> {
    const links = await this.prisma.userTrack.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      skip: index,
      take: limit + 1,
      include: { track: true },
    });
    return {
      items: links
        .slice(0, limit)
        .map((link) => this.toPublicTrack(link.track, link.createdAt)),
      index,
      limit,
      hasMore: links.length > limit,
    };
  }

  async listAllTracks(
    index: number,
    limit: number,
    query?: string,
  ): Promise<PagedResult<PublicFavoriteTrack>> {
    const term = query?.trim();
    const where: Prisma.TrackWhereInput | undefined = term
      ? {
          OR: [
            { title: { contains: term, mode: 'insensitive' } },
            { artistName: { contains: term, mode: 'insensitive' } },
            { albumTitle: { contains: term, mode: 'insensitive' } },
            { deezerId: { contains: term, mode: 'insensitive' } },
          ],
        }
      : undefined;
    const tracks = await this.prisma.track.findMany({
      where,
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

  async listAlbums(
    userId: string,
    index: number,
    limit: number,
  ): Promise<PagedResult<LibraryAlbum>> {
    const tracks = await this.getUserTracks(userId);
    const albums = this.buildAlbums(tracks);
    return {
      items: albums.slice(index, index + limit),
      index,
      limit,
      hasMore: albums.length > index + limit,
    };
  }

  async getAlbum(
    userId: string,
    albumId: string,
  ): Promise<{ album: LibraryAlbum; tracks: PublicFavoriteTrack[] } | null> {
    const links = await this.prisma.userTrack.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { track: true },
    });
    const matching = links.filter(
      (link) => this.albumIdForTrack(link.track) === albumId,
    );
    if (!matching.length) return null;
    const album = this.buildAlbums(matching.map((link) => link.track))[0]!;
    return {
      album,
      tracks: matching.map((link) =>
        this.toPublicTrack(link.track, link.createdAt),
      ),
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

  private async getUserTracks(userId: string): Promise<Track[]> {
    const links = await this.prisma.userTrack.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { track: true },
    });
    return links.map((link) => link.track);
  }

  private buildAlbums(tracks: Track[]): LibraryAlbum[] {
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

  private albumDeezerIdForTrack(track: Track): string | null {
    const metadata = track.metadata as Record<string, unknown> | null;
    const album = metadata?.album as Record<string, unknown> | undefined;
    const rawId = album?.id;
    if (typeof rawId === 'number') return String(rawId);
    if (typeof rawId === 'string' && /^\d+$/.test(rawId)) return rawId;
    return null;
  }

  private albumIdForTrack(track: Track): string {
    const albumDeezerId = this.albumDeezerIdForTrack(track);
    if (albumDeezerId) return albumDeezerId;
    const key = `${track.albumTitle ?? ''}\u0000${track.artistName ?? ''}`;
    return `local-${Buffer.from(key).toString('base64url')}`;
  }

  async getTracksForArtist(
    userId: string,
    deezerId: string,
  ): Promise<PublicFavoriteTrack[]> {
    const links = await this.prisma.userTrack.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { track: true },
    });
    const resolvedTracks = await this.resolveMissingTrackContributors(
      links.map((link) => link.track),
    );
    return links
      .map((link, index) => ({
        link,
        track: resolvedTracks[index] ?? link.track,
      }))
      .filter(({ track }) => this.trackBelongsToArtist(track, deezerId))
      .map(({ link, track }) => this.toPublicTrack(track, link.createdAt));
  }

  async getQueueStats(userId?: string): Promise<QueueStats> {
    const groups = await this.prisma.track.groupBy({
      by: ['status', 'textAnalysisStatus', 'vectorAnalysisStatus'],
      where: userId
        ? { users: { some: { userId } } }
        : undefined,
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
      remaining: 0,
    };
    let activeAdditionalAnalyses = 0;
    for (const group of groups) {
      const count = group._count._all;
      stats.total += count;
      switch (group.status) {
        case 'QUEUED':
          stats.queued += count;
          break;
        case 'DOWNLOADING':
          stats.downloading += count;
          break;
        case 'DOWNLOADED':
          stats.downloaded += count;
          break;
        case 'ANALYZING':
          stats.analyzing += count;
          break;
        case 'COMPLETED':
          if (
            group.textAnalysisStatus === 'QUEUED' ||
            group.textAnalysisStatus === 'RUNNING' ||
            group.vectorAnalysisStatus === 'QUEUED' ||
            group.vectorAnalysisStatus === 'RUNNING'
          ) {
            activeAdditionalAnalyses += count;
          } else {
            stats.completed += count;
          }
          break;
        case 'FAILED':
          stats.failed += count;
          break;
        case 'STOPPED':
          stats.stopped += count;
          break;
      }
    }
    stats.remaining =
      stats.queued +
      stats.downloading +
      stats.downloaded +
      stats.analyzing +
      activeAdditionalAnalyses;
    return stats;
  }

  toPublicTrack(track: Track, addedAt?: Date): PublicFavoriteTrack {
    const { vectorEmbedding: _vectorEmbedding, ...publicTrack } = track;
    return {
      ...publicTrack,
      ...(addedAt ? { createdAt: addedAt } : {}),
      artists: trackArtists(track),
      publicUrl: track.s3Key ? this.s3.publicUrl(track.s3Key) : null,
      publicTextAnalysisUrl: track.textAnalysisS3Key
        ? this.s3.publicUrl(track.textAnalysisS3Key)
        : null,
      albumDeezerId: this.albumDeezerIdForTrack(track),
    };
  }

  async backfillMissingTrackContributors(): Promise<number> {
    const tracks = await this.prisma.track.findMany({
      orderBy: { createdAt: 'desc' },
    });
    const missing = tracks.filter((track) => !hasResolvedContributors(track.metadata));
    if (!missing.length) return 0;
    let updated = 0;
    await this.runWithConcurrency(missing, 4, async (track) => {
      const resolved = await this.resolveTrackContributors(track);
      if (resolved !== track) updated += 1;
    });
    if (updated > 0) await this.broadcast();
    return updated;
  }

  async broadcast(): Promise<void> {
    const users = await this.prisma.user.findMany({ select: { id: true } });
    await Promise.all(
      users.map(async (user) => {
        const payload = await this.listFavorites(user.id);
        this.realtime.publish(user.id, 'music-updated', payload);
      }),
    );
  }

  async broadcastTrack(track: Track): Promise<void> {
    const links = await this.prisma.userTrack.findMany({
      where: { trackId: track.id },
      select: { userId: true },
    });
    const payload = this.toPublicTrack(track);
    for (const link of links) {
      this.realtime.emit(link.userId, 'track-progress', payload);
    }
  }

  async reconcileTrackArtistLinks(): Promise<void> {
    const [artists, tracks] = await Promise.all([
      this.prisma.favoriteArtist.findMany({ select: { deezerId: true } }),
      this.prisma.track.findMany({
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
        await this.prisma.track.update({
          where: { id: track.id },
          data: { artistDeezerId: String(metadataArtist.id) },
        });
      }),
    );
  }

  private trackBelongsToArtist(track: Track, deezerId: string): boolean {
    if (track.artistDeezerId === deezerId) return true;
    return trackArtists(track).some((artist) => artist.deezerId === deezerId);
  }

  private async resolveMissingTrackContributors(tracks: Track[]): Promise<Track[]> {
    if (!tracks.some((track) => !hasResolvedContributors(track.metadata))) return tracks;
    const resolved = [...tracks];
    await this.runWithConcurrency(tracks, 8, async (track, index) => {
      if (hasResolvedContributors(track.metadata)) return;
      resolved[index] = await this.resolveTrackContributors(track);
    });
    return resolved;
  }

  private async resolveTrackContributors(track: Track): Promise<Track> {
    if (hasResolvedContributors(track.metadata)) return track;
    const contributors = await fetchTrackContributors(track.deezerId);
    if (contributors === null) return track;
    const currentMetadata =
      track.metadata !== null && typeof track.metadata === 'object' && !Array.isArray(track.metadata)
        ? (track.metadata as Record<string, unknown>)
        : {};
    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data: { metadata: jsonValue({ ...currentMetadata, contributors }) },
    });
    return updated ?? { ...track, metadata: { ...currentMetadata, contributors } };
  }

  private async runWithConcurrency<T>(
    items: T[],
    limit: number,
    worker: (item: T, index: number) => Promise<void>,
  ): Promise<void> {
    let next = 0;
    const runners = Array.from(
      { length: Math.min(limit, items.length) },
      async () => {
        while (next < items.length) {
          const index = next;
          next += 1;
          await worker(items[index]!, index);
        }
      },
    );
    await Promise.all(runners);
  }
}

export function jsonValue(
  value: unknown,
): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  if (value === null || value === undefined) return Prisma.JsonNull;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}
