import { describe, expect, it, vi } from 'vitest';
import { MusicLibraryService } from './music-library.service.js';

function createService(): MusicLibraryService {
  const s3 = { publicUrl: vi.fn((key: string) => `https://s3.example/${key}`) };
  return new MusicLibraryService({} as never, s3 as never, {} as never);
}

describe('MusicLibraryService.toPublicTrack', () => {
  it('exposes the Deezer album id from stored track metadata', () => {
    const result = createService().toPublicTrack({
      metadata: { album: { id: 983236081 } },
      s3Key: null,
      textAnalysisS3Key: null,
    } as never);

    expect(result.albumDeezerId).toBe('983236081');
    expect(result.publicUrl).toBeNull();
    expect(result.publicTextAnalysisUrl).toBeNull();
  });

  it('returns a null album id when metadata has no numeric Deezer album id', () => {
    const result = createService().toPublicTrack({
      metadata: { album: { id: 'local' } },
      s3Key: null,
      textAnalysisS3Key: null,
    } as never);

    expect(result.albumDeezerId).toBeNull();
  });
});
