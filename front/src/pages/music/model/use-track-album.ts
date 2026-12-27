import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import {
    fetchDeezerAlbum,
    musicKeys,
    queryErrorMessage,
    type DeezerTrack,
    type FavoriteTrackProgress,
} from '@/shared/api'

export function useTrackAlbum(track: () => FavoriteTrackProgress | null) {
    const albumId = computed(() => track()?.albumDeezerId ?? null)
    const enabled = computed(() => Boolean(albumId.value))
    const query = useQuery({
        queryKey: computed(() => musicKeys.deezerAlbum(albumId.value ?? '')),
        queryFn: () => fetchDeezerAlbum(albumId.value as string),
        enabled,
    })

    const tracks = computed<DeezerTrack[]>(() =>
        enabled.value ? (query.data.value?.tracks ?? []) : []
    )
    const loading = computed(() => enabled.value && query.isPending.value)
    const error = computed(() =>
        enabled.value && query.error.value
            ? queryErrorMessage(query.error.value, 'Не удалось загрузить треки альбома')
            : ''
    )

    return { tracks, loading, error }
}
