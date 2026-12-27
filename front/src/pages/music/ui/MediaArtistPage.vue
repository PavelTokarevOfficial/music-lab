<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArtistProfile } from '@/entities/artist'
import { ChartTrackList, TrackList } from '@/entities/track'
import { MediaGrid, type MediaGridItem } from '@/shared/ui/media-grid'
import { useArtistDetail } from '../model/use-artist-detail'
import type { CatalogSource } from '../model/types'

const SECTION_LIMIT = 6

const props = defineProps<{
    source: CatalogSource
    artistId: string
}>()

const isHome = computed(() => props.source === 'home')
const showAllSavedTracks = ref(false)
const showAllTopTracks = ref(false)
const showAllAlbums = ref(false)

watch(
    () => props.artistId,
    () => {
        showAllSavedTracks.value = false
        showAllTopTracks.value = false
        showAllAlbums.value = false
    }
)

const {
    artist,
    tracks,
    topTracks,
    albums,
    loading,
    error,
    favoriteTracks,
    pendingFavoriteIds,
    pendingAnalysisKey,
    actionError,
    currentTrackId,
    isPlaying,
    playHomeTrack,
    playLibraryTrack,
    pauseTrack,
    toggleFavorite,
    startAnalysis,
    retryDownload,
} = useArtistDetail(() => props.artistId)

const visibleTracks = computed(() =>
    showAllSavedTracks.value ? tracks.value : tracks.value.slice(0, SECTION_LIMIT)
)
const visibleTopTracks = computed(() =>
    showAllTopTracks.value ? topTracks.value : topTracks.value.slice(0, SECTION_LIMIT)
)
const hasMoreTracks = computed(() => tracks.value.length > SECTION_LIMIT)
const hasMoreTopTracks = computed(() => topTracks.value.length > SECTION_LIMIT)
const allAlbumItems = computed<MediaGridItem[]>(() =>
    albums.value.map((album) => ({
        id: `album-${album.id}`,
        title: album.title,
        subtitle: [
            album.release_date?.slice(0, 4),
            album.nb_tracks ? `${album.nb_tracks} треков` : undefined,
        ]
            .filter(Boolean)
            .join(' · '),
        image: album.cover_big || album.cover_medium || album.cover || '',
        to: `/albums/${album.id}`,
    }))
)
const visibleAlbumItems = computed(() =>
    showAllAlbums.value ? allAlbumItems.value : allAlbumItems.value.slice(0, SECTION_LIMIT)
)
const hasMoreAlbums = computed(() => allAlbumItems.value.length > SECTION_LIMIT)

function toggleAllSavedTracks() {
    showAllSavedTracks.value = !showAllSavedTracks.value
}

function toggleAllTopTracks() {
    showAllTopTracks.value = !showAllTopTracks.value
}

function toggleAllAlbums() {
    showAllAlbums.value = !showAllAlbums.value
}
</script>

<template>
    <main class="min-h-screen bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100">
        <div class="mx-auto max-w-6xl">
            <ArtistProfile
                :artist="artist"
                :subtitle="isHome ? 'Популярные треки Deezer' : 'Треки из медиатеки'"
                :loading="loading"
                :error="error"
            />

            <p
                v-if="actionError"
                class="mt-6 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                {{ actionError }}
            </p>

            <template v-if="loading">
                <TrackList
                    class="mt-8"
                    title="Добавленные треки"
                    :tracks="[]"
                    :columns="2"
                    loading
                />

                <ChartTrackList
                    class="mt-10"
                    title="Треки Deezer"
                    :tracks="[]"
                    loading
                />

                <MediaGrid
                    class="mt-10"
                    title="Альбомы"
                    :items="[]"
                    loading
                />
            </template>

            <template v-else-if="artist && !error">
                <TrackList
                    v-if="tracks.length"
                    class="mt-8"
                    title="Добавленные треки"
                    :tracks="visibleTracks"
                    :columns="2"
                    :show-artist="false"
                    :current-track-id="currentTrackId"
                    :is-playing="isPlaying"
                    :see-all-button="hasMoreTracks"
                    :see-all-label="showAllSavedTracks ? 'Свернуть' : 'Смотреть все'"
                    @see-all="toggleAllSavedTracks"
                    @play="playLibraryTrack"
                    @pause="pauseTrack"
                />

                <ChartTrackList
                    class="mt-10"
                    title="Треки Deezer"
                    :tracks="visibleTopTracks"
                    :favorite-tracks="favoriteTracks"
                    :pending-favorite-ids="pendingFavoriteIds"
                    :pending-analysis-key="pendingAnalysisKey"
                    :current-track-id="currentTrackId"
                    :is-playing="isPlaying"
                    :see-all-button="hasMoreTopTracks"
                    :see-all-label="showAllTopTracks ? 'Свернуть' : 'Смотреть все'"
                    empty-text="Нет треков Deezer."
                    @see-all="toggleAllTopTracks"
                    @play="playHomeTrack"
                    @pause="pauseTrack"
                    @toggle-favorite="toggleFavorite"
                    @start-analysis="startAnalysis"
                    @retry="retryDownload"
                />

                <MediaGrid
                    class="mt-10"
                    title="Альбомы"
                    :items="visibleAlbumItems"
                    :see-all-button="hasMoreAlbums"
                    :see-all-label="showAllAlbums ? 'Свернуть' : 'Смотреть все'"
                    empty-text="Нет альбомов."
                    @see-all="toggleAllAlbums"
                />
            </template>
        </div>
    </main>
</template>
