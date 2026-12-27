<script setup lang="ts">
import { MusicSearch } from '@/features/music-search'
import { ArtistGrid } from '@/entities/artist'
import { ChartTrackList } from '@/entities/track'
import { MediaGrid } from '@/shared/ui/media-grid'
import { useHome } from '../model/use-home'
import VectorRepresentationPanel from './VectorRepresentationPanel.vue'

const {
    tracks,
    artistItems,
    albumItems,
    chartItems,
    genreItems,
    favoriteTracks,
    pendingFavoriteIds,
    pendingAnalysisKey,
    currentTrackId,
    isPlaying,
    loading,
    error,
    actionError,
    load,
    playTrack,
    pauseTrack,
    toggleFavorite,
    startAnalysis,
    retryDownload,
} = useHome()
</script>

<template>
    <main class="min-h-screen bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100">
        <div class="mx-auto max-w-6xl">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 class="text-3xl font-bold">Главная</h1>
                    <p class="mt-2 text-sm text-zinc-400">
                        Популярные треки, альбомы, артисты, чарты и жанры Deezer
                    </p>
                </div>
                <MusicSearch scope="deezer" />
            </div>

            <VectorRepresentationPanel />

            <p
                v-if="error"
                class="mt-8 flex flex-wrap items-center gap-3 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                <span>{{ error }}</span>
                <button
                    type="button"
                    @click="load"
                    class="rounded-lg bg-red-900 px-3 py-1.5 text-sm font-medium text-red-100 transition-colors hover:bg-red-800"
                >
                    Повторить
                </button>
            </p>
            <p
                v-if="actionError"
                class="mt-6 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                {{ actionError }}
            </p>

            <template v-if="!error">
                <ChartTrackList
                    class="mt-14 sm:mt-16"
                    title="Треки"
                    :tracks="tracks"
                    :loading="loading"
                    :favorite-tracks="favoriteTracks"
                    :pending-favorite-ids="pendingFavoriteIds"
                    :pending-analysis-key="pendingAnalysisKey"
                    :current-track-id="currentTrackId"
                    :is-playing="isPlaying"
                    see-all-to="/tracks"
                    empty-text="Нет треков в чарте."
                    @play="playTrack"
                    @pause="pauseTrack"
                    @toggle-favorite="toggleFavorite"
                    @start-analysis="startAnalysis"
                    @retry="retryDownload"
                />

                <ArtistGrid
                    class="mt-14 sm:mt-16"
                    title="Артисты"
                    :artists="artistItems"
                    :loading="loading"
                    link-base="/artists"
                    see-all-to="/artists"
                    empty-text="Нет артистов в чарте."
                />

                <MediaGrid
                    class="mt-14 sm:mt-16"
                    title="Альбомы"
                    :items="albumItems"
                    :loading="loading"
                    see-all-to="/albums"
                    empty-text="Нет альбомов в чарте."
                />

                <MediaGrid
                    class="mt-14 sm:mt-16"
                    title="Чарты"
                    :items="chartItems"
                    :loading="loading"
                    see-all-to="/charts"
                    empty-text="Нет чартов."
                />

                <MediaGrid
                    class="mt-14 sm:mt-16"
                    title="Жанры"
                    :items="genreItems"
                    :loading="loading"
                    see-all-to="/genres"
                    empty-text="Нет жанров."
                />
            </template>
        </div>
    </main>
</template>
