-- Completion timestamp for text analysis alongside its duration.
ALTER TABLE "FavoriteTrack" ADD COLUMN "textAnalyzedAt" TIMESTAMP(3);

-- Existing completed text analyses can be dated by the row's last update,
-- which is written when the completion callback is persisted.
UPDATE "FavoriteTrack"
SET "textAnalyzedAt" = "updatedAt"
WHERE "textAnalysisStatus" = 'COMPLETED'
  AND "textAnalyzedAt" IS NULL;
