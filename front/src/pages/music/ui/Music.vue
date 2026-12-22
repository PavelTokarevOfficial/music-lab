<script setup lang="ts">
import { MusicSearch } from '@/features/music-search'
import { ArtistGrid } from '@/entities/artist'
import { TrackList, TrackQueueStats } from '@/entities/track'
import { MediaGrid } from '@/shared/ui/media-grid'
import { useMediaLibrary } from '../model/use-media-library'

const {
    artistItems,
    tracks,
    loading,
    error,
    stats,
    albumItems,
    playlistItems,
    onFavoritesChanged,
    playTrack,
    removeTrack,
    removeArtist,
} = useMediaLibrary()
</script>

<template>
    <main class="min-h-screen bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100">
        <div class="mx-auto max-w-6xl">
            <section>
                <div class="mb-8 flex flex-wrap items-center justify-between gap-3">
                    <TrackQueueStats :stats="stats" />
                    <MusicSearch
                        scope="library"
                        @favorites-changed="onFavoritesChanged"
                    />
                </div>

                <TrackList
                    title="Избранное"
                    :tracks="tracks"
                    :loading="loading"
                    :error="error"
                    empty-text="Нет избранных треков."
                    show-status
                    show-remove
                    @remove="removeTrack"
                    @play="playTrack"
                />

                <template v-if="!loading && !error">
                    <ArtistGrid
                        class="mt-10"
                        title="Артисты"
                        :artists="artistItems"
                        empty-text="Нет избранных артистов."
                        @toggle-favorite="removeArtist"
                    />

                    <MediaGrid
                        class="mt-10"
                        title="Альбомы"
                        :items="albumItems"
                    />

                    <MediaGrid
                        class="mt-10"
                        title="Плейлисты"
                        :items="playlistItems"
                    />
                </template>
            </section>
        </div>
    </main>
</template>
