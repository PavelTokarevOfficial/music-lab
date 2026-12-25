import { ref, watch } from 'vue'
import { fetchDeezerAlbum, type DeezerTrack, type FavoriteTrackProgress } from '@/shared/api'

export function useTrackAlbum(track: () => FavoriteTrackProgress | null) {
    const tracks = ref<DeezerTrack[]>([])
    const loading = ref(false)
    const error = ref('')
    let requestId = 0

    async function load(albumId: string | null | undefined) {
        const current = ++requestId
        tracks.value = []
        error.value = ''
        if (!albumId) {
            loading.value = false
            return
        }
        loading.value = true
        try {
            const result = await fetchDeezerAlbum(albumId)
            if (current !== requestId) return
            tracks.value = result.tracks ?? []
        } catch (reason) {
            if (current !== requestId) return
            error.value =
                reason instanceof Error ? reason.message : 'Не удалось загрузить треки альбома'
        } finally {
            if (current === requestId) loading.value = false
        }
    }

    watch(
        () => track()?.albumDeezerId ?? null,
        (albumId) => {
            void load(albumId)
        },
        { immediate: true }
    )

    return { tracks, loading, error }
}
