<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { DeezerTrack } from '@/shared/api'
import { Skeleton } from '@/shared/ui/skeleton'
import {
    ChartTrackList,
    TrackDetailHeader,
    TrackLyricsSkeleton,
    TrackStatus,
    TrackStatusSkeleton,
} from '@/entities/track'
import { usePlayerStore } from '@/widgets/player'
import { useCoverPalette } from '../model/use-cover-palette'
import { useDeezerTrackActions } from '../model/use-deezer-track-actions'
import { useTrackAlbum } from '../model/use-track-album'
import { useTrackDetail } from '../model/use-track-detail'
import { useTrackLyrics } from '../model/use-track-lyrics'
import { useTrackStatus } from '../model/use-track-status'
import TrackInfoPanel from './TrackInfoPanel.vue'
import TrackInfoPanelSkeleton from './TrackInfoPanelSkeleton.vue'
import TrackLyricsPanel from './TrackLyricsPanel.vue'

const props = withDefaults(
    defineProps<{
        context?: 'library' | 'admin'
    }>(),
    {
        context: 'library',
    }
)

const route = useRoute()
const router = useRouter()
const player = usePlayerStore()
const isAdminContext = computed(() => props.context === 'admin')
const detailFallbackPath = computed(() => (isAdminContext.value ? '/settings/tracks' : '/music'))
const detailLinkBase = computed(() => (isAdminContext.value ? '/settings/tracks' : '/music/tracks'))
const {
    track,
    loading,
    error,
    removing,
    isAdmin: isTrackAdmin,
    deletingKey: trackDeletingKey,
    actionError: removeError,
    removeTrack,
    deleteTrackPermanently,
} = useTrackDetail(() => String(route.params.deezerId), {
    admin: () => isAdminContext.value,
})
const { stages, pendingAction, actionError, errorMessage, genres, runAction } = useTrackStatus(
    () => track.value,
    { admin: () => isAdminContext.value }
)
const {
    lines,
    loading: lyricsLoading,
    error: lyricsError,
} = useTrackLyrics(() => track.value?.publicTextAnalysisUrl)
const {
    tracks: albumTracks,
    loading: albumTracksLoading,
    error: albumTracksError,
} = useTrackAlbum(() => track.value)
const {
    favoriteTracks: albumFavoriteTracks,
    pendingFavoriteIds: albumPendingFavoriteIds,
    pendingAnalysisKey: albumPendingAnalysisKey,
    actionError: albumActionError,
    currentTrackId: albumCurrentTrackId,
    isPlaying: albumIsPlaying,
    playTrack: playDeezerAlbumTrack,
    pauseTrack: pauseAlbumTrack,
    toggleFavorite: toggleAlbumFavorite,
    startAnalysis: startAlbumAnalysis,
    retryDownload: retryAlbumDownload,
} = useDeezerTrackActions()

const albumSectionTitle = computed(() => {
    const albumTitle = track.value?.albumTitle?.trim()
    return albumTitle ? `Другие треки из альбома ${albumTitle}` : 'Другие треки из альбома'
})

function playAlbumTrack(selected: DeezerTrack) {
    playDeezerAlbumTrack(selected, albumTracks.value)
}

const coverUrl = computed(() => {
    const current = track.value
    if (!current) return null
    return (
        current.albumCoverXl ||
        current.albumCoverBig ||
        current.albumCoverMedium ||
        current.albumCover ||
        null
    )
})
const { themeStyle } = useCoverPalette(() => coverUrl.value)

const isCurrentTrack = computed(() =>
    Boolean(track.value && player.currentTrack?.deezerId === track.value.deezerId)
)
const isPlaying = computed(() => isCurrentTrack.value && player.isPlaying)
const isLoading = computed(() => isCurrentTrack.value && player.isLoading)

const lyricsExpanded = ref(false)
const lyricsClosing = ref(false)
const lyricsSection = ref<HTMLElement | null>(null)
const lyricsExpandStyle = ref<Record<string, string>>({})
let lyricsCloseTimer: number | null = null

function clearLyricsCloseTimer() {
    if (lyricsCloseTimer !== null) {
        window.clearTimeout(lyricsCloseTimer)
        lyricsCloseTimer = null
    }
}

function resetLyricsExpanded() {
    clearLyricsCloseTimer()
    lyricsClosing.value = false
    lyricsExpanded.value = false
}

function openLyricsExpanded() {
    const rect = lyricsSection.value?.getBoundingClientRect()
    if (rect) {
        lyricsExpandStyle.value = {
            '--lyrics-origin-top': `${Math.max(0, rect.top)}px`,
            '--lyrics-origin-right': `${Math.max(0, window.innerWidth - rect.right)}px`,
            '--lyrics-origin-bottom': `${Math.max(0, window.innerHeight - rect.bottom)}px`,
            '--lyrics-origin-left': `${Math.max(0, rect.left)}px`,
        }
    }
    lyricsClosing.value = false
    lyricsExpanded.value = true
}

function closeLyricsExpanded() {
    if (!lyricsExpanded.value || lyricsClosing.value) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        resetLyricsExpanded()
        return
    }
    lyricsClosing.value = true
    lyricsCloseTimer = window.setTimeout(() => {
        lyricsExpanded.value = false
        lyricsClosing.value = false
        lyricsCloseTimer = null
    }, 240)
}

function toggleLyricsExpanded() {
    if (lyricsExpanded.value) closeLyricsExpanded()
    else openLyricsExpanded()
}

function onWindowKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && lyricsExpanded.value && !lyricsClosing.value) {
        closeLyricsExpanded()
    }
}

onMounted(() => {
    window.addEventListener('keydown', onWindowKeydown)
})

onBeforeUnmount(() => {
    window.removeEventListener('keydown', onWindowKeydown)
    resetLyricsExpanded()
    document.body.classList.remove('overflow-hidden')
})

watch(lyricsExpanded, (expanded) => {
    document.body.classList.toggle('overflow-hidden', expanded)
})

watch(
    () => track.value?.deezerId,
    () => resetLyricsExpanded()
)

watch(
    () => track.value?.publicTextAnalysisUrl,
    (url) => {
        if (!url) resetLyricsExpanded()
    }
)

function playTrack() {
    const current = track.value
    if (!current?.publicUrl) return
    if (isCurrentTrack.value) {
        if (!player.isPlaying) player.toggle()
        return
    }
    player.playFromQueue([current], current)
}

function pauseTrack() {
    if (isCurrentTrack.value && player.isPlaying) player.toggle()
}

async function onRemoveTrack() {
    if (await removeTrack()) {
        await router.push(detailFallbackPath.value)
    }
}

async function onDeleteTrackPermanently() {
    if (await deleteTrackPermanently()) {
        await router.push(detailFallbackPath.value)
    }
}
</script>

<template>
    <component
        :is="isAdminContext ? 'div' : 'main'"
        :style="themeStyle"
        :class="
            isAdminContext
                ? 'relative overflow-hidden text-zinc-100'
                : 'relative min-h-screen overflow-hidden bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100'
        "
    >
        <div
            aria-hidden
            class="pointer-events-none absolute inset-x-0 top-0 h-[780px]"
            style="
                background:
                    radial-gradient(60% 65% at 10% 0%, var(--track-glow-a), transparent 65%),
                    radial-gradient(50% 60% at 90% 5%, var(--track-glow-b), transparent 65%),
                    linear-gradient(to bottom, transparent 55%, rgb(24 24 27));
            "
        />
        <div class="relative mx-auto max-w-6xl">
            <p
                v-if="removeError"
                class="mt-5 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                {{ removeError }}
            </p>

            <TrackDetailHeader
                :track="track"
                :loading="loading"
                :error="error"
                :is-playing="isPlaying"
                :is-loading="isLoading"
                :removing="removing || trackDeletingKey === track?.deezerId"
                :is-admin="isTrackAdmin"
                :show-remove="!isAdminContext"
                :genres="genres"
                @play="playTrack"
                @pause="pauseTrack"
                @remove="onRemoveTrack"
                @delete-permanently="onDeleteTrackPermanently"
            />

            <div
                v-if="loading || (track && !error)"
                class="mt-10 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start"
            >
                <div class="space-y-5">
                    <template v-if="loading">
                        <section
                            class="relative overflow-hidden rounded-3xl border border-white/10 bg-zinc-950/45 p-5 backdrop-blur-xl sm:p-6"
                        >
                            <TrackLyricsSkeleton />
                        </section>
                        <ChartTrackList
                            :title="albumSectionTitle"
                            :tracks="[]"
                            loading
                            status-before-duration
                            :columns="1"
                        />
                    </template>
                    <template v-else-if="track">
                        <section
                            v-if="track.publicTextAnalysisUrl"
                            ref="lyricsSection"
                            :style="lyricsExpanded ? lyricsExpandStyle : undefined"
                            :class="[
                                lyricsExpanded
                                    ? 'lyrics-card-expanded fixed inset-0 z-50 overflow-hidden rounded-none border-0 bg-zinc-950'
                                    : 'relative overflow-hidden rounded-3xl border border-white/10 bg-zinc-950/45 backdrop-blur-xl',
                                lyricsClosing ? 'lyrics-card-closing' : '',
                            ]"
                        >
                            <TrackLyricsPanel
                                :track-id="track.deezerId"
                                :url="track.publicTextAnalysisUrl"
                                :lines="lines"
                                :loading="lyricsLoading"
                                :error="lyricsError"
                                :playing="isPlaying"
                                :expanded="lyricsExpanded"
                                @toggle-expanded="toggleLyricsExpanded"
                            />
                        </section>

                        <template
                            v-if="
                                track.albumDeezerId ||
                                albumTracks.length ||
                                albumTracksLoading ||
                                albumTracksError
                            "
                        >
                            <p
                                v-if="albumActionError"
                                class="rounded-xl bg-red-950 px-4 py-3 text-red-200"
                            >
                                {{ albumActionError }}
                            </p>
                            <ChartTrackList
                                :title="albumSectionTitle"
                                :tracks="albumTracks"
                                :loading="albumTracksLoading"
                                :error="albumTracksError"
                                :favorite-tracks="albumFavoriteTracks"
                                :pending-favorite-ids="albumPendingFavoriteIds"
                                :pending-analysis-key="albumPendingAnalysisKey"
                                :link-base="detailLinkBase"
                                status-before-duration
                                :columns="1"
                                :current-track-id="albumCurrentTrackId"
                                :is-playing="albumIsPlaying"
                                empty-text="В альбоме нет треков."
                                @play="playAlbumTrack"
                                @pause="pauseAlbumTrack"
                                @toggle-favorite="toggleAlbumFavorite"
                                @start-analysis="startAlbumAnalysis"
                                @retry="retryAlbumDownload"
                            />
                        </template>
                    </template>
                </div>

                <div class="space-y-5">
                    <TrackInfoPanelSkeleton v-if="loading" />
                    <TrackInfoPanel
                        v-else-if="track"
                        :track="track"
                    />

                    <section
                        class="rounded-3xl border border-white/10 bg-zinc-950/45 p-5 backdrop-blur-xl sm:p-6"
                    >
                        <template v-if="loading">
                            <Skeleton class="mb-4 h-5 w-32" />
                            <TrackStatusSkeleton />
                        </template>
                        <template v-else-if="track">
                            <h2
                                class="mb-4 text-base font-semibold uppercase tracking-wide text-zinc-100"
                            >
                                Обработка
                            </h2>
                            <TrackStatus
                                :stages="stages"
                                :pending-action="pendingAction"
                                :action-error="actionError"
                                :error-message="errorMessage"
                                @action="runAction"
                            />
                        </template>
                    </section>
                </div>
            </div>
        </div>
    </component>
</template>

<style scoped>
.lyrics-card-expanded {
    margin: 0;
    animation: lyrics-card-expand 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

.lyrics-card-expanded.lyrics-card-closing {
    animation: lyrics-card-collapse 220ms ease-in forwards;
}

@keyframes lyrics-card-expand {
    from {
        clip-path: inset(
            var(--lyrics-origin-top, 0) var(--lyrics-origin-right, 0) var(--lyrics-origin-bottom, 0)
                var(--lyrics-origin-left, 0) round 1.5rem
        );
        opacity: 0.65;
    }
    to {
        clip-path: inset(0 0 0 0 round 0);
        opacity: 1;
    }
}

@keyframes lyrics-card-collapse {
    from {
        clip-path: inset(0 0 0 0 round 0);
        opacity: 1;
    }
    to {
        clip-path: inset(
            var(--lyrics-origin-top, 0) var(--lyrics-origin-right, 0) var(--lyrics-origin-bottom, 0)
                var(--lyrics-origin-left, 0) round 1.5rem
        );
        opacity: 0.55;
    }
}

@media (prefers-reduced-motion: reduce) {
    .lyrics-card-expanded,
    .lyrics-card-expanded.lyrics-card-closing {
        animation: none;
    }
}
</style>
