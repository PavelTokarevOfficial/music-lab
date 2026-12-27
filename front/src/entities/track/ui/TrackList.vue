<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import type { AnalysisKind, FavoriteTrackProgress } from '@/shared/api'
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
        showArtist?: boolean
        showAlbum?: boolean
        columns?: 1 | 2
        seeAllTo?: string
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
        showArtist: true,
        showAlbum: true,
        columns: 1,
        seeAllTo: '',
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
    if (props.showArtist && props.showAlbum) {
        return [track.artistName, track.albumTitle].filter(Boolean).join(' · ')
    }
    if (props.showArtist) return track.artistName || ''
    return track.albumTitle || 'Без альбома'
}

function playTitle(track: FavoriteTrackProgress): string {
    if (isPauseVisible(track)) return 'Пауза'
    return track.publicUrl ? 'Воспроизвести' : 'Трек ещё не готов к воспроизведению'
}

function playAriaLabel(track: FavoriteTrackProgress): string {
    return `${isPauseVisible(track) ? 'Пауза' : 'Воспроизвести'} ${track.title}`
}
</script>

<template>
    <section>
        <div
            v-if="title || seeAllTo"
            class="mb-3 flex items-center justify-between gap-4"
        >
            <h2
                v-if="title"
                class="text-base font-semibold uppercase tracking-wide text-zinc-100"
            >
                {{ title }}
            </h2>
            <RouterLink
                v-if="seeAllTo"
                :to="seeAllTo"
                class="group inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-800/70 px-3 py-1.5 text-sm font-medium text-zinc-300 transition-colors hover:border-white/15 hover:bg-zinc-700/80 hover:text-zinc-100"
            >
                Смотреть все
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
        <p
            v-if="loading"
            class="text-zinc-400"
        >
            Загрузка…
        </p>
        <template v-if="!loading && !error">
            <p
                v-if="!tracks.length && emptyText"
                class="rounded-xl bg-zinc-800 p-5 text-zinc-400"
            >
                {{ emptyText }}
            </p>
            <div
                v-else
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
                    :title-to="linkTitles ? `/music/tracks/${track.deezerId}` : ''"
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
    </section>
</template>
