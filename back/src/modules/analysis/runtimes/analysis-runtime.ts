export type AnalysisProgressHandler = (
  progress: number,
  stage: string,
) => void | Promise<void>;

export interface AnalysisRuntimeResult {
  payload: unknown;
  legacyGenres?: unknown[];
}

export interface AnalysisRuntime {
  readonly kind: string;
  readonly modelName: string;
  readonly modelVersion: string;
  analyze(
    inputPath: string,
    onProgress?: AnalysisProgressHandler,
    signal?: AbortSignal,
  ): Promise<AnalysisRuntimeResult>;
}
