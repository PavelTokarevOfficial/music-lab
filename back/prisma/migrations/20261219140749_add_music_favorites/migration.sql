CREATE TABLE "FavoriteArtist" (
    "id" TEXT NOT NULL,
    "deezerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "picture" TEXT,
    "pictureSmall" TEXT,
    "pictureMedium" TEXT,
    "pictureBig" TEXT,
    "pictureXl" TEXT,
    "link" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FavoriteArtist_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FavoriteTrack" (
    "id" TEXT NOT NULL,
    "deezerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleShort" TEXT,
    "link" TEXT,
    "preview" TEXT,
    "duration" INTEGER,
    "rank" INTEGER,
    "explicitLyrics" BOOLEAN NOT NULL DEFAULT false,
    "artistName" TEXT,
    "artistPicture" TEXT,
    "albumTitle" TEXT,
    "albumCover" TEXT,
    "albumCoverSmall" TEXT,
    "albumCoverMedium" TEXT,
    "albumCoverBig" TEXT,
    "albumCoverXl" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FavoriteTrack_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FavoriteArtist_deezerId_key" ON "FavoriteArtist"("deezerId");
CREATE UNIQUE INDEX "FavoriteTrack_deezerId_key" ON "FavoriteTrack"("deezerId");
