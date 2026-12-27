import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import {
    fetchDeezerPlaylist,
    fetchLibraryPlaylist,
    musicKeys,
    queryErrorMessage,
    useFavoritePlaylistMutation,
    useFavoritesQuery,
    type DeezerChartPlaylist,
    type DeezerTrack,
    type FavoritePlaylist,
} from '@/shared/api'
import { useDeezerTrackActions } from './use-deezer-track-actions'
import type { CatalogSource } from './types'

export interface PlaylistDetailHeader {
    title: string
    subtitle?: string
    image?: string | null
}

export function usePlaylistDetail(source: () => CatalogSource, playlistId: () => string) {
    const actions = useDeezerTrackActions()
    const favoritesQuery = useFavoritesQuery()
    const favoritePlaylistMutation = useFavoritePlaylistMutation()
    const playlistPending = ref(false)
    const playlistActionError = ref('')
    const enabled = computed(() => Boolean(playlistId()))
    const homeQuery = useQuery({
        queryKey: computed(() => musicKeys.deezerPlaylist(playlistId())),
        queryFn: () => fetchDeezerPlaylist(playlistId()),
        enabled: computed(() => enabled.value && source() === 'home'),
    })
    const libraryQuery = useQuery({
        queryKey: computed(() => musicKeys.libraryPlaylist(playlistId())),
        queryFn: () => fetchLibraryPlaylist(playlistId()),
        enabled: computed(() => enabled.value && source() === 'library'),
    })

    const favoritePlaylistIds = computed(
        () =>
            new Set(
                (favoritesQuery.data.value?.playlists ?? []).map((playlist) => playlist.deezerId)
            )
    )
    const isPlaylistFavorite = computed(() => favoritePlaylistIds.value.has(playlistId()))

    const payload = computed<DeezerChartPlaylist | FavoritePlaylist | null>(() => {
        if (source() === 'home') return homeQuery.data.value?.playlist ?? null
        return libraryQuery.data.value?.playlist ?? null
    })
    const tracks = computed<DeezerTrack[]>(() => {
        if (source() === 'home') return homeQuery.data.value?.tracks ?? []
        return libraryQuery.data.value?.tracks ?? []
    })
    const header = computed<PlaylistDetailHeader | null>(() => {
        if (source() === 'home') {
            const result = homeQuery.data.value
            if (!result) return null
            const creator = result.playlist.user?.name || result.playlist.creator?.name
            return {
                title: result.playlist.title,
                subtitle: [
                    creator,
                    result.playlist.nb_tracks ? `${result.playlist.nb_tracks} треков` : undefined,
                ]
                    .filter(Boolean)
                    .join(' · '),
                image:
                    result.playlist.picture_big ||
                    result.playlist.picture_medium ||
                    result.playlist.picture ||
                    null,
            }
        }
        const result = libraryQuery.data.value
        if (!result) return null
        return {
            title: result.playlist.title,
            subtitle: result.playlist.nbTracks ? `${result.playlist.nbTracks} треков` : 'Плейлист',
            image:
                result.playlist.pictureBig ||
                result.playlist.pictureMedium ||
                result.playlist.picture ||
                result.playlist.pictureSmall ||
                null,
        }
    })
    const loading = computed(() => {
        if (!enabled.value) return false
        return source() === 'home' ? homeQuery.isPending.value : libraryQuery.isPending.value
    })
    const error = computed(() => {
        const reason = source() === 'home' ? homeQuery.error.value : libraryQuery.error.value
        return reason ? queryErrorMessage(reason, 'Не удалось загрузить плейлист') : ''
    })

    function playTrack(track: DeezerTrack) {
        actions.playTrack(track, tracks.value)
    }

    async function togglePlaylistFavorite() {
        if (playlistPending.value || !payload.value) return
        const id = playlistId()
        const wasFavorite = isPlaylistFavorite.value
        playlistPending.value = true
        playlistActionError.value = ''
        try {
            if (wasFavorite) {
                await favoritePlaylistMutation.mutateAsync({
                    action: 'remove',
                    deezerId: id,
                })
            } else {
                await favoritePlaylistMutation.mutateAsync({
                    action: 'add',
                    playlist: payload.value,
                })
            }
        } catch (reason) {
            playlistActionError.value = queryErrorMessage(reason, 'Не удалось изменить избранное')
        } finally {
            playlistPending.value = false
        }
    }

    return {
        header,
        tracks,
        loading,
        error,
        isPlaylistFavorite,
        playlistPending,
        playlistActionError,
        togglePlaylistFavorite,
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
