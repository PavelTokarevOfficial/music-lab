export const KAFKA_TOPICS = {
  downloadJobs: 'music.download.jobs',
  downloadProgress: 'music.download.progress',
  downloadCompleted: 'music.download.completed',
  downloadFailed: 'music.download.failed',
  analysisJobs: 'music.analysis.jobs',
  analysisProgress: 'music.analysis.progress',
  analysisCompleted: 'music.analysis.completed',
  analysisFailed: 'music.analysis.failed',
  textAnalysisJobs: 'music.text-analysis.jobs',
  vectorAnalysisJobs: 'music.vector-analysis.jobs',
  vectorAnalysisProgress: 'music.vector-analysis.progress',
  vectorAnalysisCompleted: 'music.vector-analysis.completed',
  vectorAnalysisFailed: 'music.vector-analysis.failed',
} as const;

export interface DownloadJob {
  trackId: string;
  deezerId: string;
  title: string;
  artist: string;
}

export interface DownloadProgress {
  trackId: string;
  deezerId: string;
  percent: number;
  downloadedBytes?: number;
  totalBytes?: number;
  speed?: number | null;
  eta?: number | null;
}

export interface DownloadCompleted {
  trackId: string;
  deezerId: string;
  title: string;
  artist: string;
  filename: string;
  sizeBytes: number;
}

export interface DownloadFailed {
  trackId: string;
  deezerId: string;
  error: string;
}

export interface AnalysisJob {
  trackId: string;
  deezerId: string;
  s3Key: string;
  duration: number;
  runId: string;
}

export interface AnalysisProgress {
  trackId: string;
  deezerId: string;
  runId: string;
  percent: number;
  stage: string;
}

export interface GenreProbability {
  genre: string;
  probability: number;
}

export interface AnalysisCompleted {
  trackId: string;
  deezerId: string;
  runId: string;
  genres: GenreProbability[];
  payload: unknown;
  processingTimeMs: number;
}

export interface AnalysisFailed {
  trackId: string;
  deezerId: string;
  runId: string;
  error: string;
}

export interface TextAnalysisJob {
  trackId: string;
  deezerId: string;
  s3Key: string;
  runId: string;
}

export interface VectorAnalysisJob {
  trackId: string;
  deezerId: string;
  s3Key: string;
  runId: string;
}

export interface VectorAnalysisCompleted {
  trackId: string;
  deezerId: string;
  runId: string;
  embedding: number[];
  processingTimeMs: number;
}
