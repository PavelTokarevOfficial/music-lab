<script setup lang="ts">
import { ArtistGrid } from '@/entities/artist'
import { ChartTrackList } from '@/entities/track'
import { useGenreDetail } from '../model/use-genre-detail'
import MediaDetailHeader from './MediaDetailHeader.vue'

const props = defineProps<{
    genreId: string
}>()

const {
    genre,
    headerImage,
    tracks,
    artistItems,
    loading,
    error,
    favoriteTracks,
    pendingFavoriteIds,
    pendingAnalysisKey,
    actionError,
    currentTrackId,
    isPlaying,
    playTrack,
    pauseTrack,
    toggleFavorite,
    startAnalysis,
} = useGenreDetail(() => props.genreId)
</script>

<template>
    <main class="min-h-screen bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100">
        <div class="mx-auto max-w-6xl">
            <RouterLink
                to="/genres"
                class="text-sm text-amber-400 hover:underline"
            >
                ← Назад к жанрам
            </RouterLink>

            <MediaDetailHeader
                :title="genre?.name"
                subtitle="Жанр Deezer"
                :image="headerImage"
                :loading="loading"
                :error="error"
            />

            <p
                v-if="actionError"
                class="mt-6 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                {{ actionError }}
            </p>

            <template v-if="genre && !loading && !error">
                <ChartTrackList
                    class="mt-8"
                    title="Треки"
                    :tracks="tracks"
                    :favorite-tracks="favoriteTracks"
                    :pending-favorite-ids="pendingFavoriteIds"
                    :pending-analysis-key="pendingAnalysisKey"
                    :current-track-id="currentTrackId"
                    :is-playing="isPlaying"
                    empty-text="Нет треков."
                    @play="playTrack"
                    @pause="pauseTrack"
                    @toggle-favorite="toggleFavorite"
                    @start-analysis="startAnalysis"
                />

                <ArtistGrid
                    class="mt-10"
                    title="Артисты"
                    :artists="artistItems"
                    link-base="/artists"
                    empty-text="Нет артистов."
                />
            </template>
        </div>
    </main>
</template>
