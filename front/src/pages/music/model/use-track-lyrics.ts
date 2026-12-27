import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import type { LyricsLine } from '@/entities/track'
import { queryErrorMessage } from '@/shared/api'
import { fetchLyrics, lyricsQueryKey } from '../api/lyrics'

export function useTrackLyrics(url: () => string | null | undefined) {
    const target = computed(() => url() ?? null)
    const enabled = computed(() => Boolean(target.value))
    const query = useQuery({
        queryKey: computed(() => lyricsQueryKey(target.value ?? '')),
        queryFn: () => fetchLyrics(target.value as string),
        enabled,
    })

    const lines = computed<LyricsLine[]>(() => (enabled.value ? (query.data.value ?? []) : []))
    const loading = computed(() => enabled.value && query.isPending.value)
    const error = computed(() =>
        enabled.value && query.error.value
            ? queryErrorMessage(query.error.value, 'Не удалось загрузить текст')
            : ''
    )

    return { lines, loading, error }
}
