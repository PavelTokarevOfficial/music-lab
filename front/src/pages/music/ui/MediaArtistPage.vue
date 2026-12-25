<script setup lang="ts">
import { computed } from 'vue'
import { ArtistProfile } from '@/entities/artist'
import { ChartTrackList, TrackList } from '@/entities/track'
import { useArtistDetail } from '../model/use-artist-detail'
import type { CatalogSource } from '../model/types'

const props = defineProps<{
    source: CatalogSource
    artistId: string
}>()

const isHome = computed(() => props.source === 'home')

const {
    artist,
    tracks,
    topTracks,
    loading,
    error,
    favoriteTracks,
    pendingFavoriteIds,
    pendingAnalysisKey,
    actionError,
    currentTrackId,
    isPlaying,
    playHomeTrack,
    playLibraryTrack,
    pauseTrack,
    toggleFavorite,
    startAnalysis,
} = useArtistDetail(
    () => props.source,
    () => props.artistId
)
</script>

<template>
    <main class="min-h-screen bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100">
        <div class="mx-auto max-w-6xl">
            <RouterLink
                :to="isHome ? '/' : '/music'"
                class="text-sm text-amber-400 hover:underline"
            >
                {{ isHome ? '← Назад на главную' : '← Назад к медиатеке' }}
            </RouterLink>

            <ArtistProfile
                :artist="artist"
                :subtitle="isHome ? 'Популярные треки Deezer' : 'Треки из медиатеки'"
                :loading="loading"
                :error="error"
            />

            <p
                v-if="actionError"
                class="mt-6 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                {{ actionError }}
            </p>

            <template v-if="artist && !loading && !error">
                <ChartTrackList
                    v-if="isHome"
                    class="mt-8"
                    title="Треки"
                    :tracks="topTracks"
                    :favorite-tracks="favoriteTracks"
                    :pending-favorite-ids="pendingFavoriteIds"
                    :pending-analysis-key="pendingAnalysisKey"
                    :current-track-id="currentTrackId"
                    :is-playing="isPlaying"
                    empty-text="Нет треков."
                    @play="playHomeTrack"
                    @pause="pauseTrack"
                    @toggle-favorite="toggleFavorite"
                    @start-analysis="startAnalysis"
                />
                <TrackList
                    v-else
                    class="mt-8"
                    title="Треки"
                    :tracks="tracks"
                    :columns="2"
                    empty-text="У этого артиста пока нет сохранённых треков."
                    :show-artist="false"
                    :current-track-id="currentTrackId"
                    :is-playing="isPlaying"
                    @play="playLibraryTrack"
                    @pause="pauseTrack"
                />
            </template>
        </div>
    </main>
</template>
