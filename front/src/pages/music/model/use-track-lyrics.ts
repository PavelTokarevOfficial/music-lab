import { ref, watch } from 'vue'
import type { LyricsLine } from '@/entities/track'
import { fetchLyrics } from '../api/lyrics'

export function useTrackLyrics(url: () => string | null | undefined) {
    const lines = ref<LyricsLine[]>([])
    const loading = ref(false)
    const error = ref('')

    watch(
        url,
        async (value) => {
            lines.value = []
            error.value = ''
            if (!value) return

            loading.value = true
            try {
                lines.value = await fetchLyrics(value)
            } catch (reason) {
                error.value =
                    reason instanceof Error ? reason.message : 'Не удалось загрузить текст'
            } finally {
                loading.value = false
            }
        },
        { immediate: true }
    )

    return { lines, loading, error }
}
