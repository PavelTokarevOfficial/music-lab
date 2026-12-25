import { computed, onMounted, ref } from 'vue'
import {
    addFavoriteTrack,
    fetchFavorites,
    removeFavoriteTrack,
    type DeezerTrack,
    type FavoriteTrackProgress,
} from '@/shared/api'
import { usePlayerStore, type PlayerTrack } from '@/widgets/player'

export function useDeezerTrackActions(options: { enabled?: () => boolean } = {}) {
    const player = usePlayerStore()
    const favoriteTracks = ref<FavoriteTrackProgress[]>([])
    const pendingFavoriteIds = ref<string[]>([])
    const actionError = ref('')

    const favoriteIds = computed(() => favoriteTracks.value.map((track) => track.deezerId))
    const downloadedIds = computed(() =>
        favoriteTracks.value
            .filter((track) => Boolean(track.publicUrl))
            .map((track) => track.deezerId)
    )
    const currentTrackId = computed(() => player.currentTrack?.deezerId ?? null)
    const isPlaying = computed(() => player.isPlaying)

    async function refreshFavorites() {
        const favorites = await fetchFavorites()
        favoriteTracks.value = favorites.tracks ?? []
    }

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
        actionError.value = ''
        try {
            if (favoriteIds.value.includes(id)) {
                await removeFavoriteTrack(id)
            } else {
                await addFavoriteTrack(track)
            }
            await refreshFavorites()
        } catch (reason) {
            actionError.value =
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

    return {
        favoriteIds,
        downloadedIds,
        pendingFavoriteIds,
        actionError,
        currentTrackId,
        isPlaying,
        playTrack,
        pauseTrack,
        toggleFavorite,
    }
}
