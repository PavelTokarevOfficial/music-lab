<script setup lang="ts">
import { computed } from 'vue'
import { Heart } from '@lucide/vue'
import { ChartTrackList } from '@/entities/track'
import { usePlaylistDetail } from '../model/use-playlist-detail'
import type { CatalogSource } from '../model/types'
import MediaDetailHeader from './MediaDetailHeader.vue'

const props = defineProps<{
    source: CatalogSource
    playlistId: string
}>()

const isHome = computed(() => props.source === 'home')

const {
    header,
    tracks,
    loading,
    error,
    isPlaylistFavorite,
    playlistPending,
    playlistActionError,
    togglePlaylistFavorite,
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
} = usePlaylistDetail(
    () => props.source,
    () => props.playlistId
)
</script>

<template>
    <main class="min-h-screen bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100">
        <div class="mx-auto max-w-6xl">
            <RouterLink
                :to="isHome ? '/charts' : '/music/playlists'"
                class="text-sm text-amber-400 hover:underline"
            >
                {{ isHome ? '← Назад к чартам' : '← Назад к плейлистам' }}
            </RouterLink>

            <MediaDetailHeader
                :title="header?.title"
                :subtitle="header?.subtitle"
                :image="header?.image"
                :loading="loading"
                :error="error"
            />

            <div
                v-if="header && !loading && !error"
                class="mt-6 flex flex-wrap items-center gap-3"
            >
                <button
                    type="button"
                    @click="togglePlaylistFavorite"
                    :disabled="playlistPending"
                    class="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-zinc-950/80 px-4 py-2 text-sm font-medium text-zinc-200 transition-colors hover:border-amber-400/60 disabled:cursor-wait disabled:opacity-50"
                >
                    <Heart
                        :class="
                            isPlaylistFavorite
                                ? 'fill-amber-500 text-amber-500'
                                : 'text-zinc-300'
                        "
                        class="size-4"
                    />
                    {{ isPlaylistFavorite ? 'В медиатеке' : 'Добавить в медиатеку' }}
                </button>
            </div>
            <p
                v-if="playlistActionError"
                class="mt-4 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                {{ playlistActionError }}
            </p>
            <p
                v-if="actionError"
                class="mt-6 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                {{ actionError }}
            </p>

            <ChartTrackList
                v-if="header && !loading && !error"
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
        </div>
    </main>
</template>
