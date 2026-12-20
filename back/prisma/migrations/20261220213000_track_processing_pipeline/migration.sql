-- Track processing pipeline state lives on the song row itself.
CREATE TYPE "TrackProcessingStatus" AS ENUM (
    'QUEUED',
    'DOWNLOADING',
    'DOWNLOADED',
    'ANALYZING',
    'COMPLETED',
    'FAILED'
);

ALTER TABLE "FavoriteTrack"
    ADD COLUMN "status" "TrackProcessingStatus" NOT NULL DEFAULT 'QUEUED',
    ADD COLUMN "downloadProgress" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "downloadError" TEXT,
    ADD COLUMN "analysisProgress" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "analysisStage" TEXT NOT NULL DEFAULT 'Queued',
    ADD COLUMN "analysisError" TEXT,
    ADD COLUMN "genres" JSONB,
    ADD COLUMN "analysisPayload" JSONB,
    ADD COLUMN "processingTimeMs" INTEGER,
    ADD COLUMN "modelName" TEXT,
    ADD COLUMN "modelVersion" TEXT,
    ADD COLUMN "downloadedAt" TIMESTAMP(3),
    ADD COLUMN "analyzedAt" TIMESTAMP(3),
    ADD COLUMN "processingStartedAt" TIMESTAMP(3);

-- Existing downloads are kept and become ready for the analysis queue.
UPDATE "FavoriteTrack"
SET "status" = 'DOWNLOADED',
    "downloadProgress" = 100,
    "downloadedAt" = COALESCE("updatedAt", CURRENT_TIMESTAMP)
WHERE "s3Key" IS NOT NULL;

CREATE INDEX "FavoriteTrack_status_idx" ON "FavoriteTrack"("status");

-- The manual upload/analysis feature was removed; its tables are obsolete.
DROP TABLE IF EXISTS "AnalysisResult";
DROP TABLE IF EXISTS "AnalysisJob";
DROP TABLE IF EXISTS "StoredFile";

DROP TYPE IF EXISTS "AnalysisStatus";
DROP TYPE IF EXISTS "StoredFileType";
