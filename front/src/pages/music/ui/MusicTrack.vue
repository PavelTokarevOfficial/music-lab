<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { TrackDetailHeader, TrackLyrics, TrackStatus } from '@/entities/track'
import { usePlayerStore } from '@/widgets/player'
import { useCoverPalette } from '../model/use-cover-palette'
import { useTrackDetail } from '../model/use-track-detail'
import { useTrackLyrics } from '../model/use-track-lyrics'
import { useTrackStatus } from '../model/use-track-status'
import TrackInfoPanel from './TrackInfoPanel.vue'

const route = useRoute()
const router = useRouter()
const player = usePlayerStore()
const {
    track,
    loading,
    error,
    removing,
    actionError: removeError,
    removeTrack,
} = useTrackDetail(() => String(route.params.deezerId))
const { stages, pendingAction, actionError, errorMessage, genres, runAction } = useTrackStatus(
    () => track.value
)
const {
    lines,
    loading: lyricsLoading,
    error: lyricsError,
} = useTrackLyrics(() => track.value?.publicTextAnalysisUrl)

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

const isCurrentTrack = computed(
    () => Boolean(track.value && player.currentTrack?.deezerId === track.value.deezerId)
)
const isPlaying = computed(() => isCurrentTrack.value && player.isPlaying)
const isLoading = computed(() => isCurrentTrack.value && player.isLoading)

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
        await router.push('/music')
    }
}
</script>

<template>
    <main
        :style="themeStyle"
        class="relative min-h-screen overflow-hidden bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100"
    >
        <div
            aria-hidden
            class="pointer-events-none absolute inset-x-0 top-0 h-[780px]"
            style="background: radial-gradient(60% 65% at 10% 0%, var(--track-glow-a), transparent 65%), radial-gradient(50% 60% at 90% 5%, var(--track-glow-b), transparent 65%), linear-gradient(to bottom, transparent 55%, rgb(24 24 27))"
        />
        <div class="relative mx-auto max-w-6xl">
            <RouterLink
                to="/music"
                class="text-sm text-amber-400 hover:underline"
            >
                ← Назад к медиатеке
            </RouterLink>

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
                :removing="removing"
                :genres="genres"
                @play="playTrack"
                @pause="pauseTrack"
                @remove="onRemoveTrack"
            />

            <div
                v-if="track && !loading && !error"
                class="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start"
            >
                <div class="space-y-5">
                    <section
                        v-if="track.publicTextAnalysisUrl"
                        class="rounded-3xl border border-white/10 bg-zinc-950/45 p-5 backdrop-blur-xl sm:p-6"
                    >
                        <TrackLyrics
                            :url="track.publicTextAnalysisUrl"
                            :lines="lines"
                            :loading="lyricsLoading"
                            :error="lyricsError"
                            :current-time="isCurrentTrack ? player.currentTime : null"
                        />
                    </section>

                    <section
                        class="rounded-3xl border border-white/10 bg-zinc-950/45 p-5 backdrop-blur-xl sm:p-6"
                    >
                        <h2 class="mb-4 text-base font-semibold uppercase tracking-wide text-zinc-100">
                            Обработка
                        </h2>
                        <TrackStatus
                            :stages="stages"
                            :pending-action="pendingAction"
                            :action-error="actionError"
                            :error-message="errorMessage"
                            @action="runAction"
                        />
                    </section>
                </div>

                <TrackInfoPanel :track="track" />
            </div>
        </div>
    </main>
</template>
