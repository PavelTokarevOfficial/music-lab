<script setup lang="ts">
import { LoaderCircle, Search } from '@lucide/vue'
import { TrackList, TrackQueueStats } from '@/entities/track'
import { Input } from '@/shared/ui/input'
import { useAdminTracks } from '../model/use-admin-tracks'
import SettingsTracksBulkBar from './SettingsTracksBulkBar.vue'

const {
    items,
    loading,
    loadingMore,
    error,
    loadMoreError,
    hasMore,
    reload,
    loadMore,
    setSentinel,
    search,
    stats,
    actionError,
    retryingFailedDownloads,
    pendingAnalysisKey,
    currentTrackId,
    isPlaying,
    playTrack,
    pauseTrack,
    startAnalysis,
    retryDownload,
    retryFailedDownloads,
    deleteTrackPermanently,
} = useAdminTracks()
</script>

<template>
    <div>
        <div class="flex flex-wrap items-start justify-between gap-4">
            <div>
                <h1 class="text-2xl font-bold">Все треки</h1>
            </div>
            <div class="relative w-full max-w-sm">
                <Search
                    :size="16"
                    class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
                />
                <Input
                    :model-value="search"
                    @update:model-value="(value) => (search = String(value))"
                    placeholder="Поиск по названию, исполнителю, альбому"
                    class="border-zinc-700 bg-zinc-950 pl-9 text-zinc-100 placeholder:text-zinc-500"
                />
            </div>
        </div>

        <div
            v-if="stats"
            class="mt-4"
        >
            <TrackQueueStats :stats="stats" />
        </div>

        <p
            v-if="actionError"
            class="mt-4 rounded-xl bg-red-950 px-4 py-3 text-red-200"
        >
            {{ actionError }}
        </p>

        <p
            v-if="error"
            class="mt-6 flex flex-wrap items-center gap-3 rounded-xl bg-red-950 px-4 py-3 text-red-200"
        >
            <span>{{ error }}</span>
            <button
                type="button"
                class="rounded-lg bg-red-900 px-3 py-1.5 text-sm font-medium text-red-100 transition-colors hover:bg-red-800"
                @click="reload"
            >
                Повторить
            </button>
        </p>

        <template v-else>
            <SettingsTracksBulkBar
                class="mt-6"
                :pending="retryingFailedDownloads"
                @retry-failed-downloads="retryFailedDownloads"
            />

            <TrackList
                class="mt-4"
                :tracks="items"
                :loading="loading"
                :columns="2"
                show-status
                show-remove
                :show-library-remove="false"
                link-base="/settings/tracks"
                is-admin
                :current-track-id="currentTrackId"
                :is-playing="isPlaying"
                :pending-analysis-key="pendingAnalysisKey"
                empty-text="Треки не найдены."
                @play="playTrack"
                @pause="pauseTrack"
                @start-analysis="startAnalysis"
                @retry="retryDownload"
                @delete-permanently="deleteTrackPermanently"
            />

            <p
                v-if="loadingMore"
                class="mt-4 flex items-center gap-2 text-sm text-zinc-400"
            >
                <LoaderCircle
                    :size="16"
                    class="animate-spin"
                />
                Загрузка…
            </p>
            <p
                v-if="loadMoreError"
                class="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-red-950 px-4 py-3 text-sm text-red-200"
            >
                <span>{{ loadMoreError }}</span>
                <button
                    type="button"
                    class="rounded-lg bg-red-900 px-3 py-1.5 text-sm font-medium text-red-100 transition-colors hover:bg-red-800"
                    @click="loadMore"
                >
                    Повторить
                </button>
            </p>
            <div
                v-if="hasMore"
                :ref="setSentinel"
                class="h-4"
                aria-hidden="true"
            />
        </template>
    </div>
</template>
