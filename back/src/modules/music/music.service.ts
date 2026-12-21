import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { S3Service } from '../../infrastructure/s3/s3.service.js';
import { MusicLibraryService } from './music-library.service.js';
import { TrackProcessingService } from './track-processing.service.js';

interface DeezerCollection {
  data?: Array<Record<string, any>>;
}

@Injectable()
export class MusicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly library: MusicLibraryService,
    private readonly processing: TrackProcessingService,
    private readonly s3: S3Service,
  ) {}

  async search(query: string) {
    try {
      const [artistsResponse, tracksResponse] = await Promise.all([
        fetch(`https://api.deezer.com/search/artist?q=${encodeURIComponent(query)}&limit=12`),
        fetch(`https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=20`),
      ]);
      if (!artistsResponse.ok || !tracksResponse.ok) {
        throw new BadGatewayException('Deezer search request failed');
      }
      const artists = (await artistsResponse.json()) as DeezerCollection;
      const tracks = (await tracksResponse.json()) as DeezerCollection;
      return {
        artists: artists.data ?? [],
        tracks: tracks.data ?? [],
      };
    } catch (error) {
      if (error instanceof BadGatewayException) throw error;
      throw new BadGatewayException('Could not reach Deezer');
    }
  }

  async getFavorites() {
    return this.library.getFavorites();
  }

  async getArtist(deezerId: string) {
    const favoriteArtist = await this.prisma.favoriteArtist.findUnique({
      where: { deezerId },
    });
    let artist: Record<string, unknown> | null = favoriteArtist;
    if (!artist) {
      const response = await fetch(`https://api.deezer.com/artist/${encodeURIComponent(deezerId)}`);
      if (!response.ok) throw new NotFoundException('Artist not found');
      const deezerArtist = (await response.json()) as Record<string, unknown>;
      if (typeof deezerArtist.error === 'object') throw new NotFoundException('Artist not found');
      artist = {
        deezerId: String(deezerArtist.id),
        name: deezerArtist.name,
        picture: deezerArtist.picture,
        pictureSmall: deezerArtist.picture_small,
        pictureMedium: deezerArtist.picture_medium,
        pictureBig: deezerArtist.picture_big,
        pictureXl: deezerArtist.picture_xl,
        link: deezerArtist.link,
      };
    }

    const tracks = await this.library.getTracksForArtist(deezerId);
    let topTracks: Array<Record<string, unknown>> = [];
    try {
      const topResponse = await fetch(`https://api.deezer.com/artist/${encodeURIComponent(deezerId)}/top?limit=50`);
      if (topResponse.ok) {
        const top = (await topResponse.json()) as DeezerCollection;
        topTracks = top.data ?? [];
      }
    } catch {
      topTracks = [];
    }
    return {
      artist,
      tracks,
      topTracks,
      queue: await this.library.getQueueStats(),
    };
  }

  async addArtist(artist: Record<string, unknown>) {
    const source = this.findDeezerPayload(artist) ?? artist;
    const deezerId = this.requireDeezerId(artist);
    const favoriteArtist = await this.prisma.favoriteArtist.upsert({
      where: { deezerId },
      create: {
        deezerId,
        name: this.requireString(source, 'name'),
        picture: this.optionalString(source, 'picture'),
        pictureSmall: this.optionalString(source, 'picture_small'),
        pictureMedium: this.optionalString(source, 'picture_medium'),
        pictureBig: this.optionalString(source, 'picture_big'),
        pictureXl: this.optionalString(source, 'picture_xl'),
        link: this.optionalString(source, 'link'),
        metadata: source as Prisma.InputJsonObject,
      },
      update: {
        name: this.requireString(source, 'name'),
        picture: this.optionalString(source, 'picture'),
        pictureSmall: this.optionalString(source, 'picture_small'),
        pictureMedium: this.optionalString(source, 'picture_medium'),
        pictureBig: this.optionalString(source, 'picture_big'),
        pictureXl: this.optionalString(source, 'picture_xl'),
        link: this.optionalString(source, 'link'),
        metadata: source as Prisma.InputJsonObject,
      },
    });
    await this.library.reconcileTrackArtistLinks();
    await this.library.broadcast();
    return favoriteArtist;
  }

  async removeArtist(deezerId: string) {
    await this.prisma.favoriteArtist.deleteMany({ where: { deezerId } });
    await this.library.broadcast();
    return { success: true };
  }

  async addTrack(track: Record<string, unknown>) {
    const deezerId = this.requireDeezerId(track);
    const artist = this.objectValue(track, 'artist');
    const album = this.objectValue(track, 'album');
    const title = this.requireString(track, 'title');
    const artistName = artist ? this.optionalString(artist, 'name') : null;
    if (!artistName) throw new BadRequestException('Track artist name is required');

    const existing = await this.prisma.favoriteTrack.findUnique({ where: { deezerId } });
    const artistDeezerIdCandidate = artist ? this.optionalDeezerId(artist) : null;
    const savedArtist = artistDeezerIdCandidate
      ? await this.prisma.favoriteArtist.findUnique({ where: { deezerId: artistDeezerIdCandidate }, select: { deezerId: true } })
      : null;
    const artistDeezerId = savedArtist?.deezerId ?? null;
    const resetProcessing = !existing || existing.status === 'FAILED';
    const processingData = resetProcessing
      ? {
          status: 'QUEUED' as const,
          downloadProgress: 0,
          downloadError: null,
          analysisProgress: 0,
          analysisStage: 'Queued',
          analysisError: null,
          processingStartedAt: new Date(),
        }
      : {};
    const favorite = await this.prisma.favoriteTrack.upsert({
      where: { deezerId },
      create: {
        deezerId,
        title,
        titleShort: this.optionalString(track, 'title_short'),
        link: this.optionalString(track, 'link'),
        preview: this.optionalString(track, 'preview'),
        duration: this.optionalNumber(track, 'duration'),
        rank: this.optionalNumber(track, 'rank'),
        explicitLyrics: this.optionalBoolean(track, 'explicit_lyrics'),
        artistName: artist ? this.optionalString(artist, 'name') : null,
        artistDeezerId,
        artistPicture: artist ? this.optionalString(artist, 'picture_medium') : null,
        albumTitle: album ? this.optionalString(album, 'title') : null,
        albumCover: album ? this.optionalString(album, 'cover') : null,
        albumCoverSmall: album ? this.optionalString(album, 'cover_small') : null,
        albumCoverMedium: album ? this.optionalString(album, 'cover_medium') : null,
        albumCoverBig: album ? this.optionalString(album, 'cover_big') : null,
        albumCoverXl: album ? this.optionalString(album, 'cover_xl') : null,
        metadata: track as Prisma.InputJsonObject,
        status: 'QUEUED',
        downloadProgress: 0,
        analysisProgress: 0,
        analysisStage: 'Queued',
        processingStartedAt: new Date(),
      },
      update: {
        title,
        titleShort: this.optionalString(track, 'title_short'),
        link: this.optionalString(track, 'link'),
        preview: this.optionalString(track, 'preview'),
        duration: this.optionalNumber(track, 'duration'),
        rank: this.optionalNumber(track, 'rank'),
        explicitLyrics: this.optionalBoolean(track, 'explicit_lyrics'),
        artistName: artist ? this.optionalString(artist, 'name') : null,
        artistDeezerId,
        artistPicture: artist ? this.optionalString(artist, 'picture_medium') : null,
        albumTitle: album ? this.optionalString(album, 'title') : null,
        albumCover: album ? this.optionalString(album, 'cover') : null,
        albumCoverSmall: album ? this.optionalString(album, 'cover_small') : null,
        albumCoverMedium: album ? this.optionalString(album, 'cover_medium') : null,
        albumCoverBig: album ? this.optionalString(album, 'cover_big') : null,
        albumCoverXl: album ? this.optionalString(album, 'cover_xl') : null,
        metadata: track as Prisma.InputJsonObject,
        ...processingData,
      },
    });

    if (!existing) {
      return this.library.toPublicTrack(
        await this.processing.enqueueDownload(favorite),
      );
    }
    if (existing.status === 'FAILED') {
      return this.library.toPublicTrack(await this.processing.retry(favorite));
    }
    if (
      existing.s3Key &&
      (existing.status === 'DOWNLOADED' || existing.status === 'QUEUED')
    ) {
      await this.processing.startAutoAnalyses(favorite, false);
      const refreshed = await this.prisma.favoriteTrack.findUnique({
        where: { id: favorite.id },
      });
      return this.library.toPublicTrack(refreshed ?? favorite);
    }
    if (existing.status === 'QUEUED' && !existing.s3Key) {
      return this.library.toPublicTrack(
        await this.processing.enqueueDownload(favorite),
      );
    }
    if (
      !existing.s3Key &&
      (existing.status === 'COMPLETED' || existing.status === 'DOWNLOADED')
    ) {
      return this.library.toPublicTrack(
        await this.processing.enqueueDownload(favorite),
      );
    }
    await this.library.broadcast();
    return this.library.toPublicTrack(favorite);
  }

  async removeTrack(deezerId: string) {
    const favorite = await this.prisma.favoriteTrack.findUnique({
      where: { deezerId },
      select: { s3Key: true },
    });
    if (favorite?.s3Key) {
      try {
        await this.s3.delete(favorite.s3Key);
      } catch {
        // Favorite removal should still succeed if S3 cleanup is unavailable.
      }
    }
    await this.prisma.favoriteTrack.deleteMany({ where: { deezerId } });
    await this.library.broadcast();
    return { success: true };
  }

  async retryTrack(deezerId: string) {
    const track = await this.prisma.favoriteTrack.findUnique({ where: { deezerId } });
    if (!track) throw new NotFoundException('Track not found');
    return this.library.toPublicTrack(await this.processing.retry(track));
  }

  async stopTrackGenre(deezerId: string) {
    const track = await this.requireTrack(deezerId);
    return this.library.toPublicTrack(await this.processing.stopTrackGenre(track));
  }

  async startTrackGenre(deezerId: string) {
    const track = await this.requireTrack(deezerId);
    return this.library.toPublicTrack(await this.processing.startTrackGenre(track));
  }

  async resetTrackGenre(deezerId: string) {
    const track = await this.requireTrack(deezerId);
    return this.library.toPublicTrack(await this.processing.resetTrackGenre(track));
  }

  async stopTrackText(deezerId: string) {
    const track = await this.requireTrack(deezerId);
    return this.library.toPublicTrack(await this.processing.stopTrackText(track));
  }

  async startTrackText(deezerId: string) {
    const track = await this.requireTrack(deezerId);
    return this.library.toPublicTrack(await this.processing.startTrackText(track));
  }

  async resetTrackText(deezerId: string) {
    const track = await this.requireTrack(deezerId);
    return this.library.toPublicTrack(await this.processing.resetTrackText(track));
  }

  private async requireTrack(deezerId: string) {
    const track = await this.prisma.favoriteTrack.findUnique({ where: { deezerId } });
    if (!track) throw new NotFoundException('Track not found');
    return track;
  }

  private requireDeezerId(item: Record<string, unknown>): string {
    const deezerId = item.deezerId;
    if ((typeof deezerId === 'number' || typeof deezerId === 'string') && /^\d+$/.test(String(deezerId))) return String(deezerId);
    const id = item.id;
    if (typeof id === 'number') return String(id);
    if (typeof id === 'string' && /^\d+$/.test(id)) return id;
    const nested = this.findDeezerPayload(item);
    const nestedId = nested?.id;
    if (typeof nestedId === 'number') return String(nestedId);
    if (typeof nestedId === 'string' && /^\d+$/.test(nestedId)) return nestedId;
    if (typeof id !== 'number' && typeof id !== 'string') throw new BadRequestException('Deezer id is required');
    return String(id);
  }

  private findDeezerPayload(item: Record<string, unknown>): Record<string, unknown> | null {
    const directId = item.id;
    if (typeof directId === 'number' || (typeof directId === 'string' && /^\d+$/.test(directId))) return item;
    for (const value of Object.values(item)) {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        const found = this.findDeezerPayload(value as Record<string, unknown>);
        if (found) return found;
      }
    }
    return null;
  }

  private requireString(item: Record<string, unknown>, key: string): string {
    const value = item[key];
    if (typeof value !== 'string') throw new BadRequestException(`${key} is required`);
    return value;
  }

  private optionalString(item: Record<string, unknown>, key: string): string | null {
    const value = item[key];
    return typeof value === 'string' ? value : null;
  }

  private optionalNumber(item: Record<string, unknown>, key: string): number | null {
    const value = item[key];
    return typeof value === 'number' ? value : null;
  }

  private optionalDeezerId(item: Record<string, unknown>): string | null {
    const value = item.id;
    if (typeof value === 'number') return String(value);
    return typeof value === 'string' ? value : null;
  }

  private optionalBoolean(item: Record<string, unknown>, key: string): boolean {
    return item[key] === true;
  }

  private objectValue(item: Record<string, unknown>, key: string): Record<string, unknown> | null {
    const value = item[key];
    return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  }
}
