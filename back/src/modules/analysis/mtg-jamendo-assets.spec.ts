import { stat, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const assets = resolve(process.cwd(), 'models/mtg-jamendo');

describe('bundled MTG-Jamendo assets', () => {
  it('includes both official ONNX graphs and metadata with 87 labels', async () => {
    const extractor = await stat(resolve(assets, 'feature-extractor/discogs-effnet-bsdynamic-1.onnx'));
    const head = await stat(resolve(assets, 'classification-head/mtg_jamendo_genre-discogs-effnet-1.onnx'));
    const metadata = JSON.parse(
      await readFile(resolve(assets, 'classification-head/mtg_jamendo_genre-discogs-effnet-1.json'), 'utf8'),
    ) as { type?: string; classes?: string[] };

    expect(extractor.size).toBeGreaterThan(1_000_000);
    expect(head.size).toBeGreaterThan(1_000_000);
    expect(metadata.type).toBe('multi-label classifier');
    expect(metadata.classes).toHaveLength(87);
  });
});
