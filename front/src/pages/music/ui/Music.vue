<script setup lang="ts">
import { MusicSearch } from '@/features/music-search'
import { ArtistGrid } from '@/entities/artist'
import { TrackList } from '@/entities/track'
import { MediaGrid } from '@/shared/ui/media-grid'
import { useMediaLibrary } from '../model/use-media-library'

const {
    artistItems,
    tracks,
    favoritesLoading,
    albumsLoading,
    playlistsLoading,
    error,
    currentTrackId,
    isPlaying,
    albumItems,
    playlistItems,
    onFavoritesChanged,
    playTrack,
    pauseTrack,
    removeTrack,
    deleteTrackPermanently,
    removeArtist,
    isAdmin,
    pendingAnalysisKey,
    analysisError,
    startAnalysis,
    retryDownload,
} = useMediaLibrary()
</script>

<template>
    <main class="min-h-screen bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100">
        <div class="mx-auto max-w-6xl">
            <section>
                <div class="mb-10 flex flex-wrap items-center justify-end gap-3 sm:mb-12">
                    <MusicSearch
                        scope="library"
                        @favorites-changed="onFavoritesChanged"
                    />
                </div>

                <p
                    v-if="analysisError"
                    class="mb-4 rounded-xl bg-red-950 px-4 py-3 text-red-200"
                >
                    {{ analysisError }}
                </p>

                <TrackList
                    title="Избранное"
                    :tracks="tracks"
                    :loading="favoritesLoading"
                    :error="error"
                    empty-text="Нет избранных треков."
                    :columns="2"
                    see-all-to="/music/tracks"
                    show-status
                    show-remove
                    :is-admin="isAdmin"
                    :current-track-id="currentTrackId"
                    :is-playing="isPlaying"
                    :pending-analysis-key="pendingAnalysisKey"
                    @remove="removeTrack"
                    @delete-permanently="deleteTrackPermanently"
                    @play="playTrack"
                    @pause="pauseTrack"
                    @start-analysis="startAnalysis"
                    @retry="retryDownload"
                />

                <template v-if="!error">
                    <ArtistGrid
                        class="mt-14 sm:mt-16"
                        title="Артисты"
                        :artists="artistItems"
                        :loading="favoritesLoading"
                        link-base="/music/artists"
                        see-all-to="/music/artists"
                        empty-text="Нет избранных артистов."
                        @toggle-favorite="removeArtist"
                    />

                    <MediaGrid
                        class="mt-14 sm:mt-16"
                        title="Альбомы"
                        :items="albumItems"
                        :loading="albumsLoading"
                        see-all-to="/music/albums"
                        empty-text="Нет альбомов в медиатеке."
                    />

                    <MediaGrid
                        class="mt-14 sm:mt-16"
                        title="Плейлисты"
                        :items="playlistItems"
                        :loading="playlistsLoading"
                        see-all-to="/music/playlists"
                        empty-text="Нет плейлистов в медиатеке."
                    />
                </template>
            </section>
        </div>
    </main>
</template>
