import { Injectable } from '@nestjs/common';
import { MtgJamendoRuntimeService } from './mtg-jamendo/mtg-jamendo-runtime.service.js';
import type { AnalysisRuntime } from './analysis-runtime.js';

@Injectable()
export class AnalysisRuntimeRegistry {
  private readonly runtimes: Map<string, AnalysisRuntime>;

  constructor(mtgJamendo: MtgJamendoRuntimeService) {
    this.runtimes = new Map([[mtgJamendo.kind, mtgJamendo]]);
  }

  get(kind: string): AnalysisRuntime {
    const runtime = this.runtimes.get(kind);
    if (!runtime) throw new Error(`Analysis runtime not found: ${kind}`);
    return runtime;
  }

  getDefault(): AnalysisRuntime {
    const runtime = this.runtimes.values().next().value as AnalysisRuntime | undefined;
    if (!runtime) throw new Error('No analysis runtimes are registered');
    return runtime;
  }
}
