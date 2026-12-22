import { onMounted, ref, watch } from 'vue'
import {
    fetchFavorites,
    useMusicRealtime,
    type FavoriteTrackProgress,
    type MusicSnapshot,
} from '@/shared/api'

export function useTrackDetail(trackId: () => string) {
    const track = ref<FavoriteTrackProgress | null>(null)
    const loading = ref(true)
    const error = ref('')

    function applyTrack(updated: FavoriteTrackProgress) {
        if (track.value && updated.deezerId === track.value.deezerId) {
            track.value = { ...track.value, ...updated }
        }
    }

    function applySnapshot(snapshot: MusicSnapshot) {
        const found = snapshot.tracks.find((item) => item.deezerId === trackId())
        if (found) track.value = found
    }

    useMusicRealtime({
        onSnapshot: applySnapshot,
        onTrack: applyTrack,
    })

    async function load() {
        loading.value = true
        error.value = ''
        track.value = null
        try {
            const result = await fetchFavorites()
            const found = (result.tracks ?? []).find((item) => item.deezerId === trackId())
            if (!found) throw new Error('Трек не найден')
            track.value = found
        } catch (reason) {
            error.value = reason instanceof Error ? reason.message : 'Не удалось загрузить трек'
        } finally {
            loading.value = false
        }
    }

    onMounted(() => {
        void load()
    })
    watch(trackId, load)

    return { track, loading, error }
}
