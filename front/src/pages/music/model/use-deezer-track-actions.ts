import { computed, ref } from 'vue'
import {
    queryErrorMessage,
    useFavoriteTrackMutation,
    useFavoritesQuery,
    type DeezerTrack,
    type FavoriteTrackProgress,
} from '@/shared/api'
import { usePlayerStore, type PlayerTrack } from '@/widgets/player'
import { useTrackAnalysisActions } from './use-track-analysis-actions'

export function useDeezerTrackActions(options: { enabled?: () => boolean } = {}) {
    const player = usePlayerStore()
    const favoritesQuery = useFavoritesQuery(options)
    const favoriteTrackMutation = useFavoriteTrackMutation()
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

    const favoriteTracks = computed<FavoriteTrackProgress[]>(
        () => favoritesQuery.data.value?.tracks ?? []
    )
    const favoriteIds = computed(() => favoriteTracks.value.map((track) => track.deezerId))
    const actionError = computed(() => toggleError.value || analysisError.value)
    const currentTrackId = computed(() => player.currentTrack?.deezerId ?? null)
    const isPlaying = computed(() => player.isPlaying)

    function toPlayerTrack(track: DeezerTrack): PlayerTrack {
        const id = String(track.id)
        const favorite = favoriteTracks.value.find((item) => item.deezerId === id)
        if (favorite?.publicUrl) {
            return {
                deezerId: favorite.deezerId,
                title: favorite.title,
                artistName: favorite.artistName,
                artists: favorite.artists,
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
                await favoriteTrackMutation.mutateAsync({
                    action: 'remove',
                    deezerId: id,
                })
            } else {
                await favoriteTrackMutation.mutateAsync({
                    action: 'add',
                    track,
                })
            }
        } catch (reason) {
            toggleError.value = queryErrorMessage(reason, 'Не удалось изменить избранное')
        } finally {
            pendingFavoriteIds.value = pendingFavoriteIds.value.filter((item) => item !== id)
        }
    }

    async function retryDownload(track: FavoriteTrackProgress) {
        await retryAnalysisDownload(track)
    }

    async function deleteTrackPermanently(track: FavoriteTrackProgress) {
        await deleteFromDb(track)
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
