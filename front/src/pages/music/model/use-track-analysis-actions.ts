import { computed, ref } from 'vue'
import {
    deleteTrackCompletely,
    retryTrack,
    setTrackAnalysis,
    type AnalysisKind,
    type FavoriteTrackProgress,
} from '@/shared/api'
import { useAuthStore } from '@/features/auth'

export function useTrackAnalysisActions() {
    const auth = useAuthStore()
    const pendingActionKey = ref<string | null>(null)
    const deletingKey = ref<string | null>(null)
    const error = ref('')
    const isAdmin = computed(() => auth.isAdmin)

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

    async function retryDownload(track: FavoriteTrackProgress) {
        if (pendingActionKey.value) return
        pendingActionKey.value = `${track.deezerId}:download`
        error.value = ''
        try {
            await retryTrack(track.deezerId)
        } catch (reason) {
            error.value =
                reason instanceof Error ? reason.message : 'Не удалось повторить скачивание'
        } finally {
            pendingActionKey.value = null
        }
    }

    async function deleteTrackPermanently(
        track: FavoriteTrackProgress
    ): Promise<boolean> {
        if (!isAdmin.value || deletingKey.value) return false
        if (
            !window.confirm(
                `Удалить трек «${track.title}» из базы данных вместе с аудио и результатами анализа?`
            )
        ) {
            return false
        }
        deletingKey.value = track.deezerId
        error.value = ''
        try {
            await deleteTrackCompletely(track.deezerId)
            return true
        } catch (reason) {
            error.value =
                reason instanceof Error ? reason.message : 'Не удалось удалить трек из базы'
            return false
        } finally {
            deletingKey.value = null
        }
    }

    return {
        pendingActionKey,
        deletingKey,
        isAdmin,
        error,
        startAnalysis,
        retryDownload,
        deleteTrackPermanently,
    }
}
