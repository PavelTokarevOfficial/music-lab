<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight } from '@lucide/vue'
import type { AnalysisKind, FavoriteTrackProgress } from '@/shared/api'
import { Skeleton } from '@/shared/ui/skeleton'
import { formatTrackArtists } from '../model/track-artists'
import TrackActionsMenu from './TrackActionsMenu.vue'
import TrackRow from './TrackRow.vue'
import TrackStatusIcons from './TrackStatusIcons.vue'

const props = withDefaults(
    defineProps<{
        tracks: FavoriteTrackProgress[]
        loading?: boolean
        error?: string
        title?: string
        emptyText?: string
        showStatus?: boolean
        showRemove?: boolean
        isAdmin?: boolean
        showLibraryRemove?: boolean
        linkTitles?: boolean
        linkBase?: string
        showArtist?: boolean
        showAlbum?: boolean
        columns?: 1 | 2
        seeAllTo?: string
        seeAllButton?: boolean
        seeAllLabel?: string
        currentTrackId?: string | null
        isPlaying?: boolean
        pendingAnalysisKey?: string | null
    }>(),
    {
        loading: false,
        error: '',
        title: '',
        emptyText: '',
        showStatus: false,
        showRemove: false,
        isAdmin: false,
        showLibraryRemove: true,
        linkTitles: true,
        linkBase: '/music/tracks',
        showArtist: true,
        showAlbum: true,
        columns: 1,
        seeAllTo: '',
        seeAllButton: false,
        seeAllLabel: 'Смотреть все',
        currentTrackId: null,
        isPlaying: false,
        pendingAnalysisKey: null,
    }
)

const emit = defineEmits<{
    remove: [track: FavoriteTrackProgress]
    deletePermanently: [track: FavoriteTrackProgress]
    play: [track: FavoriteTrackProgress]
    pause: []
    retry: [track: FavoriteTrackProgress]
    startAnalysis: [track: FavoriteTrackProgress, kind: AnalysisKind]
    seeAll: []
}>()

function isCurrentTrack(track: FavoriteTrackProgress): boolean {
    return props.currentTrackId === track.deezerId
}

function isPauseVisible(track: FavoriteTrackProgress): boolean {
    return isCurrentTrack(track) && props.isPlaying
}

function isActiveTrack(track: FavoriteTrackProgress): boolean {
    return isCurrentTrack(track) && props.isPlaying
}

function subtitle(track: FavoriteTrackProgress): string {
    const artists = formatTrackArtists(track)
    if (props.showArtist && props.showAlbum) {
        return [artists, track.albumTitle].filter(Boolean).join(' · ')
    }
    if (props.showArtist) return artists
    return track.albumTitle || 'Без альбома'
}

function playTitle(track: FavoriteTrackProgress): string {
    if (isPauseVisible(track)) return 'Пауза'
    return track.publicUrl ? 'Воспроизвести' : 'Трек ещё не готов к воспроизведению'
}

function playAriaLabel(track: FavoriteTrackProgress): string {
    return `${isPauseVisible(track) ? 'Пауза' : 'Воспроизвести'} ${track.title}`
}

const skeletonRows = computed(() => (props.columns === 2 ? 12 : 6))
</script>

<template>
    <section :aria-busy="loading">
        <template v-if="loading">
            <div
                v-if="title || seeAllTo || seeAllButton"
                class="mb-3 flex items-center justify-between gap-4"
            >
                <Skeleton
                    v-if="title"
                    class="h-5 w-40 max-w-[70%]"
                />
                <Skeleton
                    v-if="seeAllTo || seeAllButton"
                    class="h-8 w-28 rounded-full"
                />
            </div>
            <div
                :class="columns === 2 ? 'grid gap-3 lg:grid-cols-2' : 'flex flex-col gap-3'"
                aria-hidden="true"
            >
                <div
                    v-for="index in skeletonRows"
                    :key="index"
                    class="flex items-center gap-3 rounded-xl bg-zinc-800 p-1.5 pr-4 ring-1 ring-inset ring-transparent"
                >
                    <Skeleton class="h-16 w-16 shrink-0 rounded-lg" />
                    <div class="min-w-0 flex-1 space-y-2">
                        <Skeleton class="h-4 w-2/5 min-w-24 max-w-56" />
                        <Skeleton class="h-3 w-1/4 min-w-16 max-w-32" />
                    </div>
                    <div
                        v-if="showStatus"
                        class="flex shrink-0 items-center gap-1.5 px-3"
                    >
                        <Skeleton
                            v-for="dot in 5"
                            :key="dot"
                            class="size-4 rounded-full"
                        />
                    </div>
                    <Skeleton
                        v-if="showRemove"
                        class="size-9 shrink-0 rounded-full"
                    />
                </div>
            </div>
            <span class="sr-only">Загрузка…</span>
        </template>
        <template v-else>
            <div
                v-if="title || seeAllTo || seeAllButton"
                class="mb-3 flex items-center justify-between gap-4"
            >
                <h2
                    v-if="title"
                    class="text-base font-semibold uppercase tracking-wide text-zinc-100"
                >
                    {{ title }}
                </h2>
                <button
                    v-if="seeAllButton"
                    type="button"
                    class="group inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-800/70 px-3 py-1.5 text-sm font-medium text-zinc-300 transition-colors hover:border-white/15 hover:bg-zinc-700/80 hover:text-zinc-100"
                    @click="emit('seeAll')"
                >
                    {{ seeAllLabel }}
                    <ChevronRight
                        :size="15"
                        class="transition-transform group-hover:translate-x-0.5"
                    />
                </button>
                <RouterLink
                    v-else-if="seeAllTo"
                    :to="seeAllTo"
                    class="group inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-800/70 px-3 py-1.5 text-sm font-medium text-zinc-300 transition-colors hover:border-white/15 hover:bg-zinc-700/80 hover:text-zinc-100"
                >
                    {{ seeAllLabel }}
                    <ChevronRight
                        :size="15"
                        class="transition-transform group-hover:translate-x-0.5"
                    />
                </RouterLink>
            </div>
            <p
                v-if="error"
                class="mb-4 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                {{ error }}
            </p>
            <template v-if="!error">
                <p
                    v-if="!tracks.length && emptyText"
                    class="rounded-xl bg-zinc-800 p-5 text-zinc-400"
                >
                    {{ emptyText }}
                </p>
                <div
                    v-else-if="tracks.length"
                    :class="columns === 2 ? 'grid gap-3 lg:grid-cols-2' : 'flex flex-col gap-3'"
                >
                    <TrackRow
                        v-for="track in tracks"
                        :key="track.deezerId"
                        :title="track.title"
                        :subtitle="subtitle(track)"
                        :cover="track.albumCoverMedium || track.albumCover || null"
                        :active="isActiveTrack(track)"
                        :playing="isPauseVisible(track)"
                        :play-disabled="!track.publicUrl && !isCurrentTrack(track)"
                        :play-title="playTitle(track)"
                        :play-aria-label="playAriaLabel(track)"
                        :title-to="linkTitles ? `${linkBase}/${track.deezerId}` : ''"
                        @play="emit('play', track)"
                        @pause="emit('pause')"
                    >
                        <template
                            v-if="showStatus || showRemove"
                            #actions
                        >
                            <TrackStatusIcons
                                v-if="showStatus"
                                :track="track"
                                :pending-action-key="pendingAnalysisKey"
                                class="px-3"
                                @retry="emit('retry', track)"
                                @start-analysis="(kind) => emit('startAnalysis', track, kind)"
                            />
                            <TrackActionsMenu
                                v-if="showRemove"
                                :track-title="track.title"
                                :is-admin="isAdmin"
                                :show-remove="showLibraryRemove"
                                @remove="emit('remove', track)"
                                @delete-permanently="emit('deletePermanently', track)"
                            />
                        </template>
                    </TrackRow>
                </div>
            </template>
        </template>
    </section>
</template>
