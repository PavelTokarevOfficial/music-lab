import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import {
    fetchDeezerGenre,
    musicKeys,
    queryErrorMessage,
    type DeezerArtist,
    type DeezerGenre,
    type DeezerTrack,
} from '@/shared/api'
import type { ArtistGridItem } from '@/entities/artist'
import { useDeezerTrackActions } from './use-deezer-track-actions'

export function useGenreDetail(genreId: () => string) {
    const actions = useDeezerTrackActions()
    const enabled = computed(() => Boolean(genreId()))
    const query = useQuery({
        queryKey: computed(() => musicKeys.deezerGenre(genreId())),
        queryFn: () => fetchDeezerGenre(genreId()),
        enabled,
    })

    const genre = computed<DeezerGenre | null>(() => query.data.value?.genre ?? null)
    const tracks = computed<DeezerTrack[]>(() => query.data.value?.tracks ?? [])
    const artists = computed<DeezerArtist[]>(() => query.data.value?.artists ?? [])
    const loading = computed(() => enabled.value && query.isPending.value)
    const error = computed(() =>
        query.error.value ? queryErrorMessage(query.error.value, 'Не удалось загрузить жанр') : ''
    )
    const headerImage = computed(
        () =>
            genre.value?.picture_big || genre.value?.picture_medium || genre.value?.picture || null
    )
    const artistItems = computed<ArtistGridItem[]>(() =>
        artists.value.map((artist) => ({
            id: String(artist.id),
            name: artist.name,
            image: artist.picture_big || artist.picture_medium || artist.picture || '',
        }))
    )

    function playTrack(track: DeezerTrack) {
        actions.playTrack(track, tracks.value)
    }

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
