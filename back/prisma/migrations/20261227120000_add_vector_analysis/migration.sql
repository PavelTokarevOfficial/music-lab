-- Vector representation analysis queued after genre analysis completes.
ALTER TABLE "FavoriteTrack"
    ADD COLUMN "vectorAnalysisStatus" TEXT NOT NULL DEFAULT 'NOT_STARTED',
    ADD COLUMN "vectorAnalysisProgress" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "vectorAnalysisStage" TEXT NOT NULL DEFAULT 'Queued',
    ADD COLUMN "vectorAnalysisError" TEXT,
    ADD COLUMN "vectorAnalysisRunId" TEXT,
    ADD COLUMN "vectorAnalysisProcessingTimeMs" INTEGER,
    ADD COLUMN "vectorAnalyzedAt" TIMESTAMP(3),
    ADD COLUMN "vectorEmbedding" JSONB;
