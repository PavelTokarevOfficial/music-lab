interface VectorMapInput {
  deezerId: string;
  title: string;
  artistName?: string | null;
  albumTitle?: string | null;
  albumCoverMedium?: string | null;
  albumCover?: string | null;
  publicUrl?: string | null;
  processedAt?: Date | null;
  processingTimeMs?: number | null;
  embedding: number[];
}

export interface VectorMapNeighbor {
  deezerId: string;
  title: string;
  similarity: number;
}

export interface VectorMapPoint {
  deezerId: string;
  title: string;
  artistName: string | null;
  albumTitle: string | null;
  albumCoverMedium: string | null;
  albumCover: string | null;
  publicUrl: string | null;
  x: number;
  y: number;
  vectorAnalyzedAt: string | null;
  processingTimeMs: number | null;
  nearest: VectorMapNeighbor[];
}

export interface VectorMapResult {
  points: VectorMapPoint[];
  summary: {
    trackCount: number;
    explainedVarianceRatio: [number, number];
  };
}

function round(value: number, digits = 6): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function dot(a: number[], b: number[]): number {
  let sum = 0;
  for (let index = 0; index < a.length; index += 1) {
    sum += a[index] * b[index];
  }
  return sum;
}

function normalize(vector: number[]): number[] | null {
  const norm = Math.sqrt(dot(vector, vector));
  if (!Number.isFinite(norm) || norm < 1e-12) return null;
  return vector.map((value) => value / norm);
}

function multiplyMatrixVector(matrix: number[][], vector: number[]): number[] {
  return matrix.map((row) => dot(row, vector));
}

function topEigenpair(
  matrix: number[][],
  orthogonalTo?: number[],
): { value: number; vector: number[] } {
  const size = matrix.length;
  if (size === 0) return { value: 0, vector: [] };

  let vector = Array.from(
    { length: size },
    (_, index) => Math.sin(index + 1) + (index % 2 === 0 ? 0.5 : -0.25),
  );
  if (orthogonalTo) {
    const projection = dot(vector, orthogonalTo);
    vector = vector.map((value, index) => value - projection * orthogonalTo[index]);
  }
  vector =
    normalize(vector) ??
    Array.from({ length: size }, () => 1 / Math.sqrt(size));

  for (let iteration = 0; iteration < 200; iteration += 1) {
    let next = multiplyMatrixVector(matrix, vector);
    if (orthogonalTo) {
      const projection = dot(next, orthogonalTo);
      next = next.map((value, index) => value - projection * orthogonalTo[index]);
    }
    const normalized = normalize(next);
    if (!normalized) {
      return {
        value: 0,
        vector: Array.from({ length: size }, () => 0),
      };
    }
    let delta = 0;
    for (let index = 0; index < size; index += 1) {
      delta = Math.max(delta, Math.abs(normalized[index] - vector[index]));
    }
    vector = normalized;
    if (delta < 1e-11) break;
  }

  const applied = multiplyMatrixVector(matrix, vector);
  const value = Math.max(0, dot(vector, applied));
  return { value, vector };
}

function normalizeSign(vector: number[]): number[] {
  let largestIndex = 0;
  for (let index = 1; index < vector.length; index += 1) {
    if (Math.abs(vector[index]) > Math.abs(vector[largestIndex])) {
      largestIndex = index;
    }
  }
  return vector[largestIndex] < 0 ? vector.map((value) => -value) : vector;
}

function cosineSimilarity(a: number[], b: number[]): number {
  const denominator = Math.sqrt(dot(a, a)) * Math.sqrt(dot(b, b));
  if (denominator < 1e-12) return 0;
  return Math.max(-1, Math.min(1, dot(a, b) / denominator));
}

export function buildVectorMap(input: VectorMapInput[]): VectorMapResult {
  const valid = input.filter(
    (item) =>
      Array.isArray(item.embedding) &&
      item.embedding.length > 0 &&
      item.embedding.every((value) => Number.isFinite(value)),
  );
  if (!valid.length) {
    return {
      points: [],
      summary: { trackCount: 0, explainedVarianceRatio: [0, 0] },
    };
  }

  const dimension = valid[0].embedding.length;
  const tracks = valid.filter((item) => item.embedding.length === dimension);
  const count = tracks.length;
  const mean = Array.from({ length: dimension }, () => 0);
  for (const track of tracks) {
    for (let index = 0; index < dimension; index += 1) {
      mean[index] += track.embedding[index] / count;
    }
  }
  const centered = tracks.map((track) =>
    track.embedding.map((value, index) => value - mean[index]),
  );
  const gram = Array.from({ length: count }, (_, row) =>
    Array.from({ length: count }, (_, column) => dot(centered[row], centered[column])),
  );

  let coords = Array.from({ length: count }, () => [0, 0] as [number, number]);
  let ratio1 = 0;
  let ratio2 = 0;
  const trace = gram.reduce((sum, row, index) => sum + row[index], 0);
  if (count >= 2 && trace > 1e-12) {
    const first = topEigenpair(gram);
    const deflated = gram.map((row, rowIndex) =>
      row.map(
        (value, columnIndex) =>
          value - first.value * first.vector[rowIndex] * first.vector[columnIndex],
      ),
    );
    const second = topEigenpair(deflated, first.vector);
    const vector1 = normalizeSign(first.vector);
    const vector2 = normalizeSign(second.vector);
    const scale1 = Math.sqrt(Math.max(0, first.value));
    const scale2 = Math.sqrt(Math.max(0, second.value));
    coords = tracks.map((_, index) => [
      vector1[index] * scale1,
      vector2[index] * scale2,
    ]);
    ratio1 = first.value / trace;
    ratio2 = second.value / trace;
  }

  const points: VectorMapPoint[] = tracks.map((track, index) => {
    const neighbors = tracks
      .map((candidate, candidateIndex) => ({
        candidate,
        candidateIndex,
        similarity: cosineSimilarity(track.embedding, candidate.embedding),
      }))
      .filter((item) => item.candidateIndex !== index)
      .sort((left, right) => right.similarity - left.similarity)
      .slice(0, 3)
      .map((item) => ({
        deezerId: item.candidate.deezerId,
        title: item.candidate.title,
        similarity: round(item.similarity, 4),
      }));

    return {
      deezerId: track.deezerId,
      title: track.title,
      artistName: track.artistName ?? null,
      albumTitle: track.albumTitle ?? null,
      albumCoverMedium: track.albumCoverMedium ?? null,
      albumCover: track.albumCover ?? null,
      publicUrl: track.publicUrl ?? null,
      x: round(coords[index][0]),
      y: round(coords[index][1]),
      vectorAnalyzedAt: track.processedAt ? track.processedAt.toISOString() : null,
      processingTimeMs: track.processingTimeMs ?? null,
      nearest: neighbors,
    };
  });

  return {
    points,
    summary: {
      trackCount: count,
      explainedVarianceRatio: [round(ratio1, 6), round(ratio2, 6)],
    },
  };
}
