<script setup lang="ts">
import { useRoute } from 'vue-router'
import { ArtistProfile } from '@/entities/artist'
import { TrackList } from '@/entities/track'
import { useArtistDetail } from '../model/use-artist-detail'

const route = useRoute()
const { artist, tracks, loading, error, playTrack } = useArtistDetail(() => String(route.params.id))
</script>

<template>
    <main class="min-h-screen bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100">
        <div class="mx-auto max-w-6xl">
            <RouterLink
                to="/music"
                class="text-sm text-amber-400 hover:underline"
            >
                ← Назад к музыке
            </RouterLink>

            <ArtistProfile
                :artist="artist"
                :loading="loading"
                :error="error"
            />

            <TrackList
                v-if="artist"
                class="mt-8"
                title="Треки"
                :tracks="tracks"
                empty-text="У этого артиста пока нет сохранённых треков."
                :show-artist="false"
                @play="playTrack"
            />
        </div>
    </main>
</template>
