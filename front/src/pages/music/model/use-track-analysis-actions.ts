import { ref } from 'vue'
import { setTrackAnalysis, type AnalysisKind, type FavoriteTrackProgress } from '@/shared/api'

export function useTrackAnalysisActions() {
    const pendingActionKey = ref<string | null>(null)
    const error = ref('')

    async function startAnalysis(track: FavoriteTrackProgress, kind: AnalysisKind) {
        if (pendingActionKey.value) return
        pendingActionKey.value = `${track.deezerId}:${kind}`
        error.value = ''
        try {
            await setTrackAnalysis(track.deezerId, kind, 'start')
        } catch (reason) {
            error.value =
                reason instanceof Error ? reason.message : 'Не удалось запустить анализ'
        } finally {
            pendingActionKey.value = null
        }
    }

    return { pendingActionKey, error, startAnalysis }
}
