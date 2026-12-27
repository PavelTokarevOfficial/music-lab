import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { fetchFavorites } from './music'
import { musicKeys } from './query-keys'

export function useFavoritesQuery(options: { enabled?: () => boolean } = {}) {
    return useQuery({
        queryKey: musicKeys.favorites(),
        queryFn: fetchFavorites,
        enabled: options.enabled ? computed(() => options.enabled?.() ?? true) : undefined,
    })
}
