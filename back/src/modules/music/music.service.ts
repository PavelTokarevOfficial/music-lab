import { BadGatewayException, BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

interface DeezerCollection {
  data?: Array<Record<string, any>>;
}

@Injectable()
export class MusicService {
  constructor(private readonly prisma: PrismaService) {}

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
    await this.reconcileTrackArtistLinks();
    const [artists, tracks] = await Promise.all([
      this.prisma.favoriteArtist.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.favoriteTrack.findMany({ orderBy: { createdAt: 'desc' } }),
    ]);
    return { artists, tracks };
  }

  private async reconcileTrackArtistLinks(): Promise<void> {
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
    await Promise.all(matchingTracks.map(async (track) => {
      const metadata = track.metadata as Record<string, unknown>;
      const metadataArtist = metadata.artist as Record<string, unknown>;
      await this.prisma.favoriteTrack.update({
        where: { id: track.id },
        data: { artistDeezerId: String(metadataArtist.id) },
      });
    }));
  }

  async getArtist(deezerId: string) {
    const favoriteArtist = await this.prisma.favoriteArtist.findUnique({
      where: { deezerId },
      include: { tracks: { orderBy: { createdAt: 'desc' } } },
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

    const tracks = await this.prisma.favoriteTrack.findMany({ orderBy: { createdAt: 'desc' } });
    const matchingTracks = tracks.filter((track) => {
      if (track.artistDeezerId === deezerId) return true;
      const metadata = track.metadata as Record<string, unknown> | null;
      const metadataArtist = metadata?.artist as Record<string, unknown> | undefined;
      return metadataArtist && String(metadataArtist.id) === deezerId;
    });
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
    return { artist, tracks: matchingTracks, topTracks };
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
    const tracks = await this.prisma.favoriteTrack.findMany({ select: { id: true, metadata: true } });
    const matchingTrackIds = tracks
      .filter((track) => {
        const metadata = track.metadata as Record<string, unknown> | null;
        const metadataArtist = metadata?.artist as Record<string, unknown> | undefined;
        return metadataArtist && String(metadataArtist.id) === deezerId;
      })
      .map((track) => track.id);
    if (matchingTrackIds.length) {
      await this.prisma.favoriteTrack.updateMany({
        where: { id: { in: matchingTrackIds } },
        data: { artistDeezerId: deezerId },
      });
    }
    return favoriteArtist;
  }

  async removeArtist(deezerId: string) {
    await this.prisma.favoriteArtist.deleteMany({ where: { deezerId } });
    return { success: true };
  }

  async addTrack(track: Record<string, unknown>) {
    const deezerId = this.requireDeezerId(track);
    const artist = this.objectValue(track, 'artist');
    const album = this.objectValue(track, 'album');
    const artistDeezerIdCandidate = artist ? this.optionalDeezerId(artist) : null;
    const savedArtist = artistDeezerIdCandidate
      ? await this.prisma.favoriteArtist.findUnique({ where: { deezerId: artistDeezerIdCandidate }, select: { deezerId: true } })
      : null;
    const artistDeezerId = savedArtist?.deezerId ?? null;
    return this.prisma.favoriteTrack.upsert({
      where: { deezerId },
      create: {
        deezerId,
        title: this.requireString(track, 'title'),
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
      },
      update: {
        title: this.requireString(track, 'title'),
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
      },
    });
  }

  async removeTrack(deezerId: string) {
    await this.prisma.favoriteTrack.deleteMany({ where: { deezerId } });
    return { success: true };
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
