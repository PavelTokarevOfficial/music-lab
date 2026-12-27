import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import {
    fetchArtistDetail,
    musicKeys,
    queryErrorMessage,
    type DeezerTrack,
    type FavoriteArtist,
    type FavoriteTrackProgress,
} from '@/shared/api'
import { usePlayerStore } from '@/widgets/player'
import { useDeezerTrackActions } from './use-deezer-track-actions'
import type { CatalogSource } from './types'

export function useArtistDetail(source: () => CatalogSource, artistId: () => string) {
    const player = usePlayerStore()
    const homeActions = useDeezerTrackActions()
    const enabled = computed(() => Boolean(artistId()))
    const query = useQuery({
        queryKey: computed(() => musicKeys.artistDetail(artistId())),
        queryFn: () => fetchArtistDetail(artistId()),
        enabled,
    })

    const artist = computed<FavoriteArtist | null>(() => query.data.value?.artist ?? null)
    const tracks = computed<FavoriteTrackProgress[]>(() =>
        source() === 'home' ? [] : (query.data.value?.tracks ?? [])
    )
    const topTracks = computed<DeezerTrack[]>(() =>
        source() === 'home' ? (query.data.value?.topTracks ?? []) : []
    )
    const loading = computed(() => enabled.value && query.isPending.value)
    const error = computed(() =>
        query.error.value
            ? queryErrorMessage(query.error.value, 'Не удалось загрузить страницу артиста')
            : ''
    )

    function playHomeTrack(track: DeezerTrack) {
        homeActions.playTrack(track, topTracks.value)
    }

    function playLibraryTrack(track: FavoriteTrackProgress) {
        player.playFromQueue(tracks.value, track)
    }

    return {
        artist,
        tracks,
        topTracks,
        loading,
        error,
        favoriteTracks: homeActions.favoriteTracks,
        pendingFavoriteIds: homeActions.pendingFavoriteIds,
        pendingAnalysisKey: homeActions.pendingAnalysisKey,
        actionError: homeActions.actionError,
        currentTrackId: homeActions.currentTrackId,
        isPlaying: homeActions.isPlaying,
        playHomeTrack,
        playLibraryTrack,
        pauseTrack: homeActions.pauseTrack,
        toggleFavorite: homeActions.toggleFavorite,
        startAnalysis: homeActions.startAnalysis,
        retryDownload: homeActions.retryDownload,
    }
}
