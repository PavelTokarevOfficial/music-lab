<script setup lang="ts">
import { ChartTrackList, TrackList } from '@/entities/track'
import { useHomeTracksList } from '../model/use-home-catalog'
import { useLibraryTracksList } from '../model/use-library-catalog'
import type { CatalogSource } from '../model/types'
import CatalogListShell from './CatalogListShell.vue'

const props = defineProps<{
    source: CatalogSource
}>()

const {
    items: homeItems,
    loading: homeLoading,
    loadingMore: homeLoadingMore,
    error: homeError,
    loadMoreError: homeLoadMoreError,
    hasMore: homeHasMore,
    reload: reloadHome,
    loadMore: loadMoreHome,
    favoriteTracks,
    pendingFavoriteIds,
    pendingAnalysisKey: homePendingAnalysisKey,
    actionError: homeActionError,
    currentTrackId: homeCurrentTrackId,
    isPlaying: homeIsPlaying,
    playTrack: playHomeTrack,
    pauseTrack: pauseHomeTrack,
    toggleFavorite,
    startAnalysis: startHomeAnalysis,
} = useHomeTracksList(() => props.source === 'home')

const {
    items: libraryItems,
    loading: libraryLoading,
    loadingMore: libraryLoadingMore,
    error: libraryError,
    loadMoreError: libraryLoadMoreError,
    hasMore: libraryHasMore,
    reload: reloadLibrary,
    loadMore: loadMoreLibrary,
    actionError: libraryActionError,
    currentTrackId: libraryCurrentTrackId,
    isPlaying: libraryIsPlaying,
    playTrack: playLibraryTrack,
    pauseTrack: pauseLibraryTrack,
    removeTrack,
    pendingAnalysisKey: libraryPendingAnalysisKey,
    startAnalysis: startLibraryAnalysis,
} = useLibraryTracksList(() => props.source === 'library')
</script>

<template>
    <CatalogListShell
        :title="source === 'home' ? 'Треки' : 'Избранное'"
        :back-to="source === 'home' ? '/' : '/music'"
        :back-label="source === 'home' ? '← Назад на главную' : '← Назад к медиатеке'"
        :loading="source === 'home' ? homeLoading : libraryLoading"
        :error="source === 'home' ? homeError : libraryError"
        :loading-more="source === 'home' ? homeLoadingMore : libraryLoadingMore"
        :has-more="source === 'home' ? homeHasMore : libraryHasMore"
        :load-more-error="source === 'home' ? homeLoadMoreError : libraryLoadMoreError"
        @retry="source === 'home' ? reloadHome() : reloadLibrary()"
        @load-more="source === 'home' ? loadMoreHome() : loadMoreLibrary()"
    >
        <template v-if="source === 'home'">
            <p
                v-if="homeActionError"
                class="mb-4 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                {{ homeActionError }}
            </p>
            <ChartTrackList
                :tracks="homeItems"
                :favorite-tracks="favoriteTracks"
                :pending-favorite-ids="pendingFavoriteIds"
                :pending-analysis-key="homePendingAnalysisKey"
                :current-track-id="homeCurrentTrackId"
                :is-playing="homeIsPlaying"
                empty-text="Нет треков в чарте."
                @play="playHomeTrack"
                @pause="pauseHomeTrack"
                @toggle-favorite="toggleFavorite"
                @start-analysis="startHomeAnalysis"
            />
        </template>
        <template v-else>
            <p
                v-if="libraryActionError"
                class="mb-4 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                {{ libraryActionError }}
            </p>
            <TrackList
                :tracks="libraryItems"
                :columns="2"
                show-status
                show-remove
                :current-track-id="libraryCurrentTrackId"
                :is-playing="libraryIsPlaying"
                :pending-analysis-key="libraryPendingAnalysisKey"
                empty-text="Нет избранных треков."
                @remove="removeTrack"
                @play="playLibraryTrack"
                @pause="pauseLibraryTrack"
                @start-analysis="startLibraryAnalysis"
            />
        </template>
    </CatalogListShell>
</template>
