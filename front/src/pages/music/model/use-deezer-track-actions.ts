import { computed, onMounted, ref } from 'vue'
import {
    addFavoriteTrack,
    fetchFavorites,
    removeFavoriteTrack,
    useMusicRealtime,
    type DeezerTrack,
    type FavoriteTrackProgress,
    type MusicSnapshot,
} from '@/shared/api'
import { usePlayerStore, type PlayerTrack } from '@/widgets/player'
import { useTrackAnalysisActions } from './use-track-analysis-actions'

export function useDeezerTrackActions(options: { enabled?: () => boolean } = {}) {
    const player = usePlayerStore()
    const favoriteTracks = ref<FavoriteTrackProgress[]>([])
    const pendingFavoriteIds = ref<string[]>([])
    const toggleError = ref('')
    const {
        pendingActionKey: pendingAnalysisKey,
        error: analysisError,
        startAnalysis,
        retryDownload: retryAnalysisDownload,
        isAdmin,
        deletingKey,
        deleteTrackPermanently: deleteFromDb,
    } = useTrackAnalysisActions()

    const favoriteIds = computed(() => favoriteTracks.value.map((track) => track.deezerId))
    const actionError = computed(() => toggleError.value || analysisError.value)
    const currentTrackId = computed(() => player.currentTrack?.deezerId ?? null)
    const isPlaying = computed(() => player.isPlaying)

    async function refreshFavorites() {
        const favorites = await fetchFavorites()
        favoriteTracks.value = favorites.tracks ?? []
    }

    function applySnapshot(snapshot: MusicSnapshot) {
        favoriteTracks.value = snapshot.tracks
    }

    function applyTrack(updated: FavoriteTrackProgress) {
        const index = favoriteTracks.value.findIndex((item) => item.deezerId === updated.deezerId)
        if (index >= 0) {
            favoriteTracks.value[index] = { ...favoriteTracks.value[index], ...updated }
        } else {
            favoriteTracks.value.unshift(updated)
        }
    }

    useMusicRealtime(
        {
            onSnapshot: applySnapshot,
            onTrack: applyTrack,
        },
        { enabled: options.enabled }
    )

    function toPlayerTrack(track: DeezerTrack): PlayerTrack {
        const id = String(track.id)
        const favorite = favoriteTracks.value.find((item) => item.deezerId === id)
        if (favorite?.publicUrl) {
            return {
                deezerId: favorite.deezerId,
                title: favorite.title,
                artistName: favorite.artistName,
                albumCoverMedium: favorite.albumCoverMedium,
                albumCover: favorite.albumCover,
                publicUrl: favorite.publicUrl,
            }
        }
        return {
            deezerId: id,
            title: track.title,
            artistName: track.artist?.name,
            albumCoverMedium: track.album?.cover_medium,
            albumCover: track.album?.cover,
            publicUrl: track.preview ?? null,
            isPreview: true,
        }
    }

    function playTrack(track: DeezerTrack, queue: DeezerTrack[]) {
        player.playFromQueue(queue.map(toPlayerTrack), toPlayerTrack(track))
    }

    function pauseTrack() {
        if (player.isPlaying) player.toggle()
    }

    async function toggleFavorite(track: DeezerTrack) {
        const id = String(track.id)
        if (pendingFavoriteIds.value.includes(id)) return
        pendingFavoriteIds.value = [...pendingFavoriteIds.value, id]
        toggleError.value = ''
        try {
            if (favoriteIds.value.includes(id)) {
                await removeFavoriteTrack(id)
            } else {
                await addFavoriteTrack(track)
            }
            await refreshFavorites()
        } catch (reason) {
            toggleError.value =
                reason instanceof Error ? reason.message : 'Не удалось изменить избранное'
        } finally {
            pendingFavoriteIds.value = pendingFavoriteIds.value.filter((item) => item !== id)
        }
    }

    onMounted(() => {
        if (!(options.enabled?.() ?? true)) return
        void refreshFavorites().catch(() => {
            // Previews remain playable even if favorites cannot be loaded.
        })
    })

    async function retryDownload(track: FavoriteTrackProgress) {
        await retryAnalysisDownload(track)
    }

    async function deleteTrackPermanently(track: FavoriteTrackProgress) {
        if (!(await deleteFromDb(track))) return
        favoriteTracks.value = favoriteTracks.value.filter(
            (item) => item.deezerId !== track.deezerId
        )
    }

    return {
        favoriteTracks,
        pendingFavoriteIds,
        pendingAnalysisKey,
        actionError,
        currentTrackId,
        isPlaying,
        isAdmin,
        deletingKey,
        playTrack,
        pauseTrack,
        toggleFavorite,
        startAnalysis,
        retryDownload,
        deleteTrackPermanently,
    }
}
