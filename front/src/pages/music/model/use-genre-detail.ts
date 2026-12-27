import { computed, onMounted, ref, watch } from 'vue'
import {
    fetchDeezerGenre,
    type DeezerArtist,
    type DeezerGenre,
    type DeezerTrack,
} from '@/shared/api'
import type { ArtistGridItem } from '@/entities/artist'
import { useDeezerTrackActions } from './use-deezer-track-actions'

export function useGenreDetail(genreId: () => string) {
    const actions = useDeezerTrackActions()
    const genre = ref<DeezerGenre | null>(null)
    const tracks = ref<DeezerTrack[]>([])
    const artists = ref<DeezerArtist[]>([])
    const loading = ref(true)
    const error = ref('')
    let requestId = 0

    const headerImage = computed(
        () =>
            genre.value?.picture_big ||
            genre.value?.picture_medium ||
            genre.value?.picture ||
            null
    )
    const artistItems = computed<ArtistGridItem[]>(() =>
        artists.value.map((artist) => ({
            id: String(artist.id),
            name: artist.name,
            image: artist.picture_big || artist.picture_medium || artist.picture || '',
        }))
    )

    async function load() {
        const current = ++requestId
        loading.value = true
        error.value = ''
        genre.value = null
        tracks.value = []
        artists.value = []
        try {
            const result = await fetchDeezerGenre(genreId())
            if (current !== requestId) return
            genre.value = result.genre
            tracks.value = result.tracks ?? []
            artists.value = result.artists ?? []
        } catch (reason) {
            if (current !== requestId) return
            error.value =
                reason instanceof Error ? reason.message : 'Не удалось загрузить жанр'
        } finally {
            if (current === requestId) loading.value = false
        }
    }

    function playTrack(track: DeezerTrack) {
        actions.playTrack(track, tracks.value)
    }

    onMounted(() => {
        void load()
    })
    watch(genreId, () => {
        void load()
    })

    return {
        genre,
        headerImage,
        tracks,
        artistItems,
        loading,
        error,
        favoriteTracks: actions.favoriteTracks,
        pendingFavoriteIds: actions.pendingFavoriteIds,
        pendingAnalysisKey: actions.pendingAnalysisKey,
        actionError: actions.actionError,
        currentTrackId: actions.currentTrackId,
        isPlaying: actions.isPlaying,
        playTrack,
        pauseTrack: actions.pauseTrack,
        toggleFavorite: actions.toggleFavorite,
        startAnalysis: actions.startAnalysis,
        retryDownload: actions.retryDownload,
    }
}
