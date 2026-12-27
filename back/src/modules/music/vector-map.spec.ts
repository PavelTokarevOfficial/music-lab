import { describe, expect, it } from 'vitest';
import { buildVectorMap } from './vector-map.js';

describe('buildVectorMap', () => {
  it('projects track embeddings to 2D and returns nearest neighbors', () => {
    const result = buildVectorMap([
      {
        deezerId: '1',
        title: 'First',
        artistName: 'A',
        albumTitle: 'Album',
        publicUrl: 'https://s3/first.mp3',
        embedding: [1, 0, 0],
      },
      {
        deezerId: '2',
        title: 'Second',
        artistName: 'B',
        publicUrl: 'https://s3/second.mp3',
        embedding: [0.9, 0.1, 0],
      },
      {
        deezerId: '3',
        title: 'Third',
        artistName: 'C',
        embedding: [0, 0, 1],
      },
    ]);

    expect(result.summary.trackCount).toBe(3);
    expect(result.points).toHaveLength(3);
    expect(result.points[0]).toMatchObject({
      deezerId: '1',
      title: 'First',
      publicUrl: 'https://s3/first.mp3',
    });
    expect(result.points[0]!.nearest[0]).toMatchObject({
      deezerId: '2',
      title: 'Second',
    });
    expect(result.points[0]!.x).toEqual(expect.any(Number));
    expect(result.points[0]!.y).toEqual(expect.any(Number));
  });

  it('skips invalid embeddings and handles an empty list', () => {
    expect(buildVectorMap([])).toEqual({
      points: [],
      summary: { trackCount: 0, explainedVarianceRatio: [0, 0] },
    });

    const result = buildVectorMap([
      {
        deezerId: '1',
        title: 'Broken',
        embedding: [],
      },
      {
        deezerId: '2',
        title: 'Valid',
        embedding: [1, 0],
      },
    ]);
    expect(result.summary.trackCount).toBe(1);
    expect(result.points[0]!.deezerId).toBe('2');
    expect(result.points[0]!.nearest).toEqual([]);
  });
});
