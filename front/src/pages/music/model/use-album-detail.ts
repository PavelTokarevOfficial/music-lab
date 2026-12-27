import { onMounted, ref, watch } from 'vue'
import {
    fetchDeezerAlbum,
    fetchLibraryAlbum,
    useMusicRealtime,
    type DeezerTrack,
    type FavoriteTrackProgress,
    type MusicSnapshot,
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
    const header = ref<AlbumDetailHeader | null>(null)
    const homeTracks = ref<DeezerTrack[]>([])
    const libraryTracks = ref<FavoriteTrackProgress[]>([])
    const loading = ref(true)
    const error = ref('')
    let requestId = 0

    function applyTrack(track: FavoriteTrackProgress) {
        if (source() !== 'library') return
        const index = libraryTracks.value.findIndex((item) => item.deezerId === track.deezerId)
        if (index >= 0) {
            libraryTracks.value[index] = { ...libraryTracks.value[index], ...track }
        }
    }

    function applySnapshot(snapshot: MusicSnapshot) {
        if (source() !== 'library') return
        const byDeezerId = new Map(snapshot.tracks.map((track) => [track.deezerId, track]))
        libraryTracks.value = libraryTracks.value.map(
            (track) => byDeezerId.get(track.deezerId) ?? track
        )
    }

    useMusicRealtime({
        onSnapshot: applySnapshot,
        onTrack: applyTrack,
    })

    async function load() {
        const current = ++requestId
        loading.value = true
        error.value = ''
        header.value = null
        homeTracks.value = []
        libraryTracks.value = []
        try {
            if (source() === 'home') {
                const result = await fetchDeezerAlbum(albumId())
                if (current !== requestId) return
                header.value = {
                    title: result.album.title,
                    subtitle: result.album.artist?.name,
                    image:
                        result.album.cover_big ||
                        result.album.cover_medium ||
                        result.album.cover ||
                        null,
                }
                homeTracks.value = result.tracks ?? []
            } else {
                const result = await fetchLibraryAlbum(albumId())
                if (current !== requestId) return
                header.value = {
                    title: result.album.title,
                    subtitle: [result.album.artistName, `${result.album.trackCount} треков`]
                        .filter(Boolean)
                        .join(' · '),
                    image: result.album.coverBig || result.album.coverMedium || null,
                }
                libraryTracks.value = result.tracks ?? []
            }
        } catch (reason) {
            if (current !== requestId) return
            error.value =
                reason instanceof Error ? reason.message : 'Не удалось загрузить альбом'
        } finally {
            if (current === requestId) loading.value = false
        }
    }

    function playHomeTrack(track: DeezerTrack) {
        homeActions.playTrack(track, homeTracks.value)
    }

    function playLibraryTrack(track: FavoriteTrackProgress) {
        player.playFromQueue(libraryTracks.value, track)
    }

    onMounted(() => {
        void load()
    })
    watch([source, albumId], () => {
        void load()
    })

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
