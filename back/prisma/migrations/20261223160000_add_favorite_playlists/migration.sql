-- Saved Deezer playlists shown in the media library.
CREATE TABLE "FavoritePlaylist" (
    "id" TEXT NOT NULL,
    "deezerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "nbTracks" INTEGER,
    "picture" TEXT,
    "pictureSmall" TEXT,
    "pictureMedium" TEXT,
    "pictureBig" TEXT,
    "pictureXl" TEXT,
    "link" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FavoritePlaylist_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FavoritePlaylist_deezerId_key" ON "FavoritePlaylist"("deezerId");
