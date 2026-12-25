<script setup lang="ts">
import { computed } from 'vue'
import { ChartTrackList, TrackList } from '@/entities/track'
import { useAlbumDetail } from '../model/use-album-detail'
import type { CatalogSource } from '../model/types'
import MediaDetailHeader from './MediaDetailHeader.vue'

const props = defineProps<{
    source: CatalogSource
    albumId: string
}>()

const isHome = computed(() => props.source === 'home')

const {
    header,
    homeTracks,
    libraryTracks,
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
} = useAlbumDetail(
    () => props.source,
    () => props.albumId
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

            <MediaDetailHeader
                :title="header?.title"
                :subtitle="header?.subtitle"
                :image="header?.image"
                :loading="loading"
                :error="error"
            />

            <p
                v-if="actionError"
                class="mt-6 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                {{ actionError }}
            </p>

            <template v-if="header && !loading && !error">
                <ChartTrackList
                    v-if="isHome"
                    class="mt-8"
                    title="Треки"
                    :tracks="homeTracks"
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
                    :tracks="libraryTracks"
                    :columns="2"
                    :show-album="false"
                    :current-track-id="currentTrackId"
                    :is-playing="isPlaying"
                    empty-text="В этом альбоме нет сохранённых треков."
                    @play="playLibraryTrack"
                    @pause="pauseTrack"
                />
            </template>
        </div>
    </main>
</template>
