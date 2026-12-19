ALTER TABLE "FavoriteTrack" ADD COLUMN "artistDeezerId" TEXT;

ALTER TABLE "FavoriteTrack"
ADD CONSTRAINT "FavoriteTrack_artistDeezerId_fkey"
FOREIGN KEY ("artistDeezerId") REFERENCES "FavoriteArtist"("deezerId")
ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE "FavoriteTrack" AS track
SET "artistDeezerId" = track.metadata->'artist'->>'id'
FROM "FavoriteArtist" AS artist
WHERE track.metadata->'artist'->>'id' = artist."deezerId";
