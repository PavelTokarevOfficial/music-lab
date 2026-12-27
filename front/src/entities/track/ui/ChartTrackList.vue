<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight } from '@lucide/vue'
import type { AnalysisKind, DeezerTrack, FavoriteTrackProgress } from '@/shared/api'
import { Skeleton } from '@/shared/ui/skeleton'
import { formatTrackArtists } from '../model/track-artists'
import TrackRow from './TrackRow.vue'
import TrackStatusIcons from './TrackStatusIcons.vue'

const props = withDefaults(
    defineProps<{
        tracks: DeezerTrack[]
        title?: string
        emptyText?: string
        loading?: boolean
        error?: string
        favoriteTracks?: FavoriteTrackProgress[]
        pendingFavoriteIds?: string[]
        pendingAnalysisKey?: string | null
        statusBeforeDuration?: boolean
        seeAllTo?: string
        seeAllButton?: boolean
        seeAllLabel?: string
        linkBase?: string
        columns?: 1 | 2
        currentTrackId?: string | null
        isPlaying?: boolean
    }>(),
    {
        title: '',
        emptyText: '',
        loading: false,
        error: '',
        favoriteTracks: () => [],
        pendingFavoriteIds: () => [],
        pendingAnalysisKey: null,
        statusBeforeDuration: false,
        seeAllTo: '',
        seeAllButton: false,
        seeAllLabel: 'Смотреть все',
        linkBase: '/music/tracks',
        columns: 2,
        currentTrackId: null,
        isPlaying: false,
    }
)

const emit = defineEmits<{
    play: [track: DeezerTrack]
    pause: []
    toggleFavorite: [track: DeezerTrack]
    retry: [track: FavoriteTrackProgress]
    startAnalysis: [track: FavoriteTrackProgress, kind: AnalysisKind]
    seeAll: []
}>()

const skeletonRows = computed(() => (props.columns === 2 ? 12 : 6))

const rows = computed(() =>
    props.tracks.map((track, index) => {
        const favorite = favoriteTrackFor(track)
        const downloaded = Boolean(favorite?.publicUrl)
        return {
            track,
            index,
            favorite,
            artistName: favorite
                ? formatTrackArtists(favorite)
                : (track.artist?.name ?? ''),
            titleTo: downloaded ? `${props.linkBase}/${track.id}` : '',
            titleHref: downloaded ? '' : (track.link ?? ''),
        }
    })
)

function formatDuration(seconds?: number): string {
    if (!seconds || seconds < 0) return ''
    const minutes = Math.floor(seconds / 60)
    const rest = Math.floor(seconds % 60)
    return `${minutes}:${String(rest).padStart(2, '0')}`
}

function isCurrentTrack(track: DeezerTrack): boolean {
    return props.currentTrackId === String(track.id)
}

function isPauseVisible(track: DeezerTrack): boolean {
    return isCurrentTrack(track) && props.isPlaying
}

function isActiveTrack(track: DeezerTrack): boolean {
    return isCurrentTrack(track) && props.isPlaying
}

function favoriteTrackFor(track: DeezerTrack): FavoriteTrackProgress | undefined {
    return props.favoriteTracks.find((item) => item.deezerId === String(track.id))
}

function isFavoriteTrack(track: DeezerTrack): boolean {
    return Boolean(favoriteTrackFor(track))
}

function isPreviewTrack(track: DeezerTrack): boolean {
    return !isFavoriteTrack(track)
}

function playableUrl(track: DeezerTrack): string | null {
    const favorite = favoriteTrackFor(track)
    return favorite?.publicUrl || track.preview || null
}

function isPlayDisabled(track: DeezerTrack): boolean {
    return !playableUrl(track)
}

function playTitle(track: DeezerTrack): string {
    if (isPauseVisible(track)) return 'Пауза'
    if (favoriteTrackFor(track)?.publicUrl) return 'Воспроизвести'
    if (!track.preview) return 'Воспроизведение недоступно'
    return isFavoriteTrack(track)
        ? 'Воспроизвести предпросмотр (30 сек), пока трек скачивается'
        : 'Воспроизвести предпросмотр (30 сек)'
}

function playAriaLabel(track: DeezerTrack): string {
    return `${isPauseVisible(track) ? 'Пауза' : 'Воспроизвести'} ${track.title}`
}

function emitStartAnalysis(track: DeezerTrack, kind: AnalysisKind) {
    const favorite = favoriteTrackFor(track)
    if (favorite) emit('startAnalysis', favorite, kind)
}
</script>

<template>
    <section :aria-busy="loading">
        <template v-if="loading">
            <div
                v-if="title || seeAllTo || seeAllButton"
                class="mb-4 flex items-center justify-between gap-4"
            >
                <Skeleton
                    v-if="title"
                    class="h-5 w-64 max-w-[70%]"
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
                    class="flex items-center gap-3 rounded-xl bg-zinc-800 p-2 pr-4 ring-1 ring-inset ring-transparent"
                >
                    <div class="flex w-6 shrink-0 justify-center">
                        <Skeleton class="h-4 w-4" />
                    </div>
                    <Skeleton class="h-14 w-14 shrink-0 rounded-lg" />
                    <div class="min-w-0 flex-1 space-y-2">
                        <Skeleton class="h-4 w-2/5 min-w-24 max-w-56" />
                        <Skeleton class="h-3 w-1/4 min-w-16 max-w-32" />
                    </div>
                    <div
                        v-if="statusBeforeDuration"
                        class="flex shrink-0 items-center gap-1.5 px-3"
                    >
                        <Skeleton
                            v-for="dot in 5"
                            :key="dot"
                            class="size-4 rounded-full"
                        />
                    </div>
                    <Skeleton class="h-4 w-10 shrink-0" />
                    <Skeleton class="size-9 shrink-0 rounded-full" />
                </div>
            </div>
            <span class="sr-only">Загрузка…</span>
        </template>
        <template v-else>
            <div
                v-if="title || seeAllTo || seeAllButton"
                class="mb-4 flex items-center justify-between gap-4"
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
                        v-for="row in rows"
                        :key="row.track.id"
                        size="sm"
                        :title="row.track.title"
                        :subtitle="row.artistName"
                        :cover="row.track.album?.cover_medium || row.track.album?.cover || null"
                        :position="row.track.position ?? row.index + 1"
                        :duration="formatDuration(row.track.duration)"
                        :active="isActiveTrack(row.track)"
                        :playing="isPauseVisible(row.track)"
                        :play-disabled="isPlayDisabled(row.track)"
                        :play-title="playTitle(row.track)"
                        :play-aria-label="playAriaLabel(row.track)"
                        :preview="isPreviewTrack(row.track)"
                        :title-to="row.titleTo"
                        :title-href="row.titleHref"
                        show-favorite
                        :favorite="isFavoriteTrack(row.track)"
                        :favorite-pending="pendingFavoriteIds.includes(String(row.track.id))"
                        @play="emit('play', row.track)"
                        @pause="emit('pause')"
                        @toggle-favorite="emit('toggleFavorite', row.track)"
                    >
                        <template
                            v-if="row.favorite && statusBeforeDuration"
                            #status
                        >
                            <TrackStatusIcons
                                :track="row.favorite"
                                :pending-action-key="pendingAnalysisKey"
                                class="px-3"
                                @retry="emit('retry', row.favorite)"
                                @start-analysis="(kind) => emitStartAnalysis(row.track, kind)"
                            />
                        </template>
                        <template
                            v-if="row.favorite && !statusBeforeDuration"
                            #actions
                        >
                            <TrackStatusIcons
                                :track="row.favorite"
                                :pending-action-key="pendingAnalysisKey"
                                class="px-3"
                                @retry="emit('retry', row.favorite)"
                                @start-analysis="(kind) => emitStartAnalysis(row.track, kind)"
                            />
                        </template>
                    </TrackRow>
                </div>
            </template>
        </template>
    </section>
</template>
