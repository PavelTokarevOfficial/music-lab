import { computed, ref } from 'vue'
import {
    queryErrorMessage,
    useDeleteTrackMutation,
    useRetryTrackMutation,
    useTrackAnalysisMutation,
    type AnalysisKind,
    type FavoriteTrackProgress,
} from '@/shared/api'
import { useAuthStore } from '@/features/auth'

export function useTrackAnalysisActions() {
    const auth = useAuthStore()
    const analysisMutation = useTrackAnalysisMutation()
    const retryMutation = useRetryTrackMutation()
    const deleteMutation = useDeleteTrackMutation()
    const pendingActionKey = ref<string | null>(null)
    const deletingKey = ref<string | null>(null)
    const error = ref('')
    const isAdmin = computed(() => auth.isAdmin)

    async function startAnalysis(track: FavoriteTrackProgress, kind: AnalysisKind) {
        if (pendingActionKey.value) return
        pendingActionKey.value = `${track.deezerId}:${kind}`
        error.value = ''
        try {
            await analysisMutation.mutateAsync({
                deezerId: track.deezerId,
                kind,
                action: 'start',
            })
        } catch (reason) {
            error.value = queryErrorMessage(reason, 'Не удалось запустить анализ')
        } finally {
            pendingActionKey.value = null
        }
    }

    async function retryDownload(track: FavoriteTrackProgress) {
        if (pendingActionKey.value) return
        pendingActionKey.value = `${track.deezerId}:download`
        error.value = ''
        try {
            await retryMutation.mutateAsync(track.deezerId)
        } catch (reason) {
            error.value = queryErrorMessage(reason, 'Не удалось повторить скачивание')
        } finally {
            pendingActionKey.value = null
        }
    }

    async function deleteTrackPermanently(track: FavoriteTrackProgress): Promise<boolean> {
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
            await deleteMutation.mutateAsync(track.deezerId)
            return true
        } catch (reason) {
            error.value = queryErrorMessage(reason, 'Не удалось удалить трек из базы')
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
