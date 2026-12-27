import { computed, onMounted, ref, watch } from 'vue'
import {
    addFavoritePlaylist,
    fetchDeezerPlaylist,
    fetchFavorites,
    fetchLibraryPlaylist,
    removeFavoritePlaylist,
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
    const header = ref<PlaylistDetailHeader | null>(null)
    const tracks = ref<DeezerTrack[]>([])
    const loading = ref(true)
    const error = ref('')
    const payload = ref<DeezerChartPlaylist | FavoritePlaylist | null>(null)
    const favoritePlaylistIds = ref<string[]>([])
    const playlistPending = ref(false)
    const playlistActionError = ref('')
    const isPlaylistFavorite = computed(() => favoritePlaylistIds.value.includes(playlistId()))
    let requestId = 0

    async function refreshFavoritePlaylists() {
        const favorites = await fetchFavorites()
        favoritePlaylistIds.value = (favorites.playlists ?? []).map((playlist) => playlist.deezerId)
    }

    async function load() {
        const current = ++requestId
        loading.value = true
        error.value = ''
        header.value = null
        payload.value = null
        tracks.value = []
        try {
            if (source() === 'home') {
                const result = await fetchDeezerPlaylist(playlistId())
                if (current !== requestId) return
                const creator = result.playlist.user?.name || result.playlist.creator?.name
                header.value = {
                    title: result.playlist.title,
                    subtitle: [
                        creator,
                        result.playlist.nb_tracks
                            ? `${result.playlist.nb_tracks} треков`
                            : undefined,
                    ]
                        .filter(Boolean)
                        .join(' · '),
                    image:
                        result.playlist.picture_big ||
                        result.playlist.picture_medium ||
                        result.playlist.picture ||
                        null,
                }
                payload.value = result.playlist
                tracks.value = result.tracks ?? []
            } else {
                const result = await fetchLibraryPlaylist(playlistId())
                if (current !== requestId) return
                header.value = {
                    title: result.playlist.title,
                    subtitle: result.playlist.nbTracks
                        ? `${result.playlist.nbTracks} треков`
                        : 'Плейлист',
                    image:
                        result.playlist.pictureBig ||
                        result.playlist.pictureMedium ||
                        result.playlist.picture ||
                        result.playlist.pictureSmall ||
                        null,
                }
                payload.value = result.playlist
                tracks.value = result.tracks ?? []
            }
        } catch (reason) {
            if (current !== requestId) return
            error.value =
                reason instanceof Error ? reason.message : 'Не удалось загрузить плейлист'
        } finally {
            if (current === requestId) loading.value = false
        }
    }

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
                await removeFavoritePlaylist(id)
            } else {
                await addFavoritePlaylist(payload.value)
            }
            await refreshFavoritePlaylists()
        } catch (reason) {
            playlistActionError.value =
                reason instanceof Error ? reason.message : 'Не удалось изменить избранное'
        } finally {
            playlistPending.value = false
        }
    }

    onMounted(() => {
        void load()
        void refreshFavoritePlaylists().catch(() => {
            // The detail page stays usable if favorite playlists cannot be loaded.
        })
    })
    watch([source, playlistId], () => {
        void load()
    })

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
