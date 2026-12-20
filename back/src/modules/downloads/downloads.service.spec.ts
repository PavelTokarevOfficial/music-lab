import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BadGatewayException, BadRequestException } from '@nestjs/common';
import { DownloadsService } from './downloads.service.js';

describe('DownloadsService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('rejects an empty title before calling the downloader', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const service = new DownloadsService();

    await expect(service.download('   ', 'Artist')).rejects.toBeInstanceOf(BadRequestException);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('proxies download requests to the downloader service', async () => {
    const payload = {
      title: 'Test track',
      artist: 'Artist',
      filename: 'Artist - Test track.mp3',
      size_bytes: 1234,
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ results: [{ id: 'dQw4w9WgXcQ', title: 'Test track', artist: 'Artist', duration: 180 }] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => payload,
      });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('DOWNLOADER_URL', 'http://downloader:8000');
    const service = new DownloadsService();

    await expect(service.download(' Test track ', ' Artist ')).resolves.toEqual(payload);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://downloader:8000/search',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ title: 'Test track', artist: 'Artist' }),
      }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      'http://downloader:8000/download',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ id: 'dQw4w9WgXcQ', title: 'Test track', artist: 'Artist' }),
      }),
    );
  });

  it('maps no search result to a bad request', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ results: [] }),
    }));
    const service = new DownloadsService();

    await expect(service.download('missing', 'Artist')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('maps upstream failures to a bad gateway', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const service = new DownloadsService();

    await expect(service.download('track', 'Artist')).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('maps downloader concurrency limits to a bad gateway', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 429 }));
    const service = new DownloadsService();

    await expect(service.search('track', 'Artist')).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('lists files from the shared downloads volume', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'downloads-'));
    writeFileSync(join(directory, 'item-1__track.mp3'), 'audio');
    vi.stubEnv('DOWNLOADS_DIR', directory);
    try {
      const service = new DownloadsService();
      const result = await service.list();

      expect(result.files).toHaveLength(1);
      expect(result.files[0].filename).toBe('item-1__track.mp3');
      expect(result.files[0].sizeBytes).toBe(5);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
