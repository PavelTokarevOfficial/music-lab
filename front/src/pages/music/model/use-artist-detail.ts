import { onMounted, ref, watch } from 'vue'
import {
    fetchArtistDetail,
    useMusicRealtime,
    type DeezerTrack,
    type FavoriteArtist,
    type FavoriteTrackProgress,
    type MusicSnapshot,
} from '@/shared/api'
import { usePlayerStore } from '@/widgets/player'
import { useDeezerTrackActions } from './use-deezer-track-actions'
import type { CatalogSource } from './types'

export function useArtistDetail(source: () => CatalogSource, artistId: () => string) {
    const player = usePlayerStore()
    const homeActions = useDeezerTrackActions()
    const artist = ref<FavoriteArtist | null>(null)
    const tracks = ref<FavoriteTrackProgress[]>([])
    const topTracks = ref<DeezerTrack[]>([])
    const loading = ref(true)
    const error = ref('')
    let requestId = 0

    function applyTrack(track: FavoriteTrackProgress) {
        if (source() !== 'library') return
        const index = tracks.value.findIndex((item) => item.deezerId === track.deezerId)
        if (index >= 0) {
            tracks.value[index] = { ...tracks.value[index], ...track }
        }
    }

    function applySnapshot(snapshot: MusicSnapshot) {
        if (source() !== 'library') return
        const byDeezerId = new Map(snapshot.tracks.map((track) => [track.deezerId, track]))
        tracks.value = tracks.value.map((track) => byDeezerId.get(track.deezerId) ?? track)
    }

    useMusicRealtime({
        onSnapshot: applySnapshot,
        onTrack: applyTrack,
    })

    async function load() {
        const current = ++requestId
        loading.value = true
        error.value = ''
        artist.value = null
        tracks.value = []
        topTracks.value = []
        try {
            const result = await fetchArtistDetail(artistId())
            if (current !== requestId) return
            artist.value = result.artist
            if (source() === 'home') {
                topTracks.value = result.topTracks ?? []
            } else {
                tracks.value = result.tracks ?? []
            }
        } catch (reason) {
            if (current !== requestId) return
            error.value =
                reason instanceof Error ? reason.message : 'Не удалось загрузить страницу артиста'
        } finally {
            if (current === requestId) loading.value = false
        }
    }

    function playHomeTrack(track: DeezerTrack) {
        homeActions.playTrack(track, topTracks.value)
    }

    function playLibraryTrack(track: FavoriteTrackProgress) {
        player.playFromQueue(tracks.value, track)
    }

    onMounted(() => {
        void load()
    })
    watch([source, artistId], () => {
        void load()
    })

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
