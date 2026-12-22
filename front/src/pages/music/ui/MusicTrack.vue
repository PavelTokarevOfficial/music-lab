<script setup lang="ts">
import { useRoute } from 'vue-router'
import { TrackAudioPlayer, TrackDetailHeader, TrackLyrics, TrackStatus } from '@/entities/track'
import { useTrackDetail } from '../model/use-track-detail'
import { useTrackLyrics } from '../model/use-track-lyrics'
import { useTrackStatus } from '../model/use-track-status'

const route = useRoute()
const { track, loading, error } = useTrackDetail(() => String(route.params.deezerId))
const { stages, pendingAction, actionError, errorMessage, genres, runAction } = useTrackStatus(
    () => track.value
)
const {
    lines,
    loading: lyricsLoading,
    error: lyricsError,
} = useTrackLyrics(() => track.value?.publicTextAnalysisUrl)
</script>

<template>
    <main class="min-h-screen bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100">
        <div class="mx-auto max-w-5xl">
            <RouterLink
                to="/music"
                class="text-sm text-amber-400 hover:underline"
            >
                ← Назад к медиатеке
            </RouterLink>

            <TrackDetailHeader
                :track="track"
                :loading="loading"
                :error="error"
            />

            <template v-if="track">
                <TrackStatus
                    class="mt-3"
                    :stages="stages"
                    :pending-action="pendingAction"
                    :action-error="actionError"
                    :error-message="errorMessage"
                    :genres="genres"
                    @action="runAction"
                />
                <TrackAudioPlayer
                    class="mt-5"
                    :src="track.publicUrl"
                />
                <TrackLyrics
                    class="mt-3"
                    :url="track.publicTextAnalysisUrl"
                    :lines="lines"
                    :loading="lyricsLoading"
                    :error="lyricsError"
                />
            </template>
        </div>
    </main>
</template>
