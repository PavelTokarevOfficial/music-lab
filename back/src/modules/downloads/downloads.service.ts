import { BadGatewayException, BadRequestException, Injectable } from '@nestjs/common';
import { readdir, stat } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';

const YTDLP_REQUEST_TIMEOUT_MS = 5 * 60 * 1000;

export interface SearchResult {
  id: string;
  title: string;
  artist: string;
  duration: number | null;
}

export interface DownloadedTrack {
  title: string;
  artist: string;
  filename: string;
  size_bytes: number;
}

export interface SharedDownload {
  filename: string;
  sizeBytes: number;
  modifiedAt: string;
}

@Injectable()
export class DownloadsService {
  private readonly downloaderUrl =
    process.env.TRACK_DOWNLOADER_URL ||
    process.env.DOWNLOADER_URL ||
    'http://localhost:8000';
  private readonly downloadsDir = process.env.DOWNLOADS_DIR || resolve(process.cwd(), '.downloads');

  async search(title: string, artist: string): Promise<{ results: SearchResult[] }> {
    const normalizedTitle = title?.trim();
    const normalizedArtist = artist?.trim();
    if (!normalizedTitle) throw new BadRequestException('Track title is required');
    if (!normalizedArtist) throw new BadRequestException('Artist is required');

    const response = await this.request('/search', {
      title: normalizedTitle,
      artist: normalizedArtist,
    });
    return (await response.json()) as { results: SearchResult[] };
  }

  async download(title: string, artist: string): Promise<DownloadedTrack> {
    const normalized = title?.trim();
    const normalizedArtist = artist?.trim();
    if (!normalized) throw new BadRequestException('Track title is required');
    if (!normalizedArtist) throw new BadRequestException('Artist is required');

    const search = await this.search(normalized, normalizedArtist);
    const selected = search.results[0];
    if (!selected) throw new BadRequestException('No track found');

    const response = await this.request('/download', {
      id: selected.id,
      title: normalized,
      artist: normalizedArtist,
    });
    return (await response.json()) as DownloadedTrack;
  }

  private async request(path: string, body: Record<string, unknown>): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(`${this.downloaderUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(YTDLP_REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new BadGatewayException('Downloader service is unavailable');
    }

    if (response.status === 404) throw new BadRequestException('No track found');
    if (response.status === 422) throw new BadRequestException('Invalid downloader request');
    if (response.status === 429) throw new BadGatewayException('Too many concurrent downloads');
    if (!response.ok) throw new BadGatewayException('Downloader service request failed');
    return response;
  }

  async list(): Promise<{ files: SharedDownload[] }> {
    let entries;
    try {
      entries = await readdir(this.downloadsDir, { withFileTypes: true });
    } catch {
      return { files: [] };
    }

    const files: SharedDownload[] = [];
    for (const entry of entries) {
      if (!entry.isFile() || entry.name.startsWith('.')) continue;
      const info = await stat(resolve(this.downloadsDir, entry.name));
      files.push({
        filename: entry.name,
        sizeBytes: info.size,
        modifiedAt: info.mtime.toISOString(),
      });
    }
    files.sort((left, right) => right.modifiedAt.localeCompare(left.modifiedAt));
    return { files };
  }

  resolveFile(filename: string): string {
    const safeFilename = basename(filename);
    if (!safeFilename || safeFilename !== filename) {
      throw new BadRequestException('Invalid downloaded filename');
    }
    const filePath = resolve(this.downloadsDir, safeFilename);
    if (dirname(filePath) !== resolve(this.downloadsDir)) {
      throw new BadRequestException('Invalid downloaded filename');
    }
    return filePath;
  }
}
