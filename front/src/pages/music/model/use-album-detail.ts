import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import {
    fetchDeezerAlbum,
    fetchLibraryAlbum,
    musicKeys,
    queryErrorMessage,
    type DeezerTrack,
    type FavoriteTrackProgress,
} from '@/shared/api'
import { usePlayerStore } from '@/widgets/player'
import { useDeezerTrackActions } from './use-deezer-track-actions'
import type { CatalogSource } from './types'

export interface AlbumDetailHeader {
    title: string
    subtitle?: string
    image?: string | null
}

export function useAlbumDetail(source: () => CatalogSource, albumId: () => string) {
    const player = usePlayerStore()
    const homeActions = useDeezerTrackActions()
    const enabled = computed(() => Boolean(albumId()))
    const homeQuery = useQuery({
        queryKey: computed(() => musicKeys.deezerAlbum(albumId())),
        queryFn: () => fetchDeezerAlbum(albumId()),
        enabled: computed(() => enabled.value && source() === 'home'),
    })
    const libraryQuery = useQuery({
        queryKey: computed(() => musicKeys.libraryAlbum(albumId())),
        queryFn: () => fetchLibraryAlbum(albumId()),
        enabled: computed(() => enabled.value && source() === 'library'),
    })

    const header = computed<AlbumDetailHeader | null>(() => {
        if (source() === 'home') {
            const result = homeQuery.data.value
            if (!result) return null
            return {
                title: result.album.title,
                subtitle: result.album.artist?.name,
                image:
                    result.album.cover_big ||
                    result.album.cover_medium ||
                    result.album.cover ||
                    null,
            }
        }
        const result = libraryQuery.data.value
        if (!result) return null
        return {
            title: result.album.title,
            subtitle: [result.album.artistName, `${result.album.trackCount} треков`]
                .filter(Boolean)
                .join(' · '),
            image: result.album.coverBig || result.album.coverMedium || null,
        }
    })
    const homeTracks = computed<DeezerTrack[]>(() =>
        source() === 'home' ? (homeQuery.data.value?.tracks ?? []) : []
    )
    const libraryTracks = computed<FavoriteTrackProgress[]>(() =>
        source() === 'library' ? (libraryQuery.data.value?.tracks ?? []) : []
    )
    const loading = computed(() => {
        if (!enabled.value) return false
        return source() === 'home' ? homeQuery.isPending.value : libraryQuery.isPending.value
    })
    const error = computed(() => {
        const reason = source() === 'home' ? homeQuery.error.value : libraryQuery.error.value
        return reason ? queryErrorMessage(reason, 'Не удалось загрузить альбом') : ''
    })

    function playHomeTrack(track: DeezerTrack) {
        homeActions.playTrack(track, homeTracks.value)
    }

    function playLibraryTrack(track: FavoriteTrackProgress) {
        player.playFromQueue(libraryTracks.value, track)
    }

    return {
        header,
        homeTracks,
        libraryTracks,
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
