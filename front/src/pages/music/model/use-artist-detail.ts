import { onMounted, ref, watch } from 'vue'
import {
    fetchArtistDetail,
    useMusicRealtime,
    type FavoriteArtist,
    type FavoriteTrackProgress,
    type MusicSnapshot,
} from '@/shared/api'
import { usePlayerStore } from '@/widgets/player'

export function useArtistDetail(artistId: () => string) {
    const player = usePlayerStore()
    const artist = ref<FavoriteArtist | null>(null)
    const tracks = ref<FavoriteTrackProgress[]>([])
    const loading = ref(true)
    const error = ref('')

    function applyTrack(track: FavoriteTrackProgress) {
        const index = tracks.value.findIndex((item) => item.deezerId === track.deezerId)
        if (index >= 0) {
            tracks.value[index] = { ...tracks.value[index], ...track }
        }
    }

    function applySnapshot(snapshot: MusicSnapshot) {
        const byDeezerId = new Map(snapshot.tracks.map((track) => [track.deezerId, track]))
        tracks.value = tracks.value.map((track) => byDeezerId.get(track.deezerId) ?? track)
    }

    useMusicRealtime({
        onSnapshot: applySnapshot,
        onTrack: applyTrack,
    })

    async function load() {
        loading.value = true
        error.value = ''
        try {
            const result = await fetchArtistDetail(artistId())
            artist.value = result.artist
            tracks.value = result.tracks
        } catch (reason) {
            error.value =
                reason instanceof Error ? reason.message : 'Не удалось загрузить страницу артиста'
        } finally {
            loading.value = false
        }
    }

    function playTrack(track: FavoriteTrackProgress) {
        player.playFromQueue(tracks.value, track)
    }

    onMounted(() => {
        void load()
    })
    watch(artistId, load)

    return { artist, tracks, loading, error, playTrack }
}
