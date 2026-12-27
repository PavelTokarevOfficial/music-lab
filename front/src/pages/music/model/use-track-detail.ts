import { computed, ref, watch } from 'vue'
import {
    queryErrorMessage,
    useFavoriteTrackMutation,
    useFavoritesQuery,
    type FavoriteTrackProgress,
} from '@/shared/api'
import { useTrackAnalysisActions } from './use-track-analysis-actions'

export function useTrackDetail(trackId: () => string) {
    const favoritesQuery = useFavoritesQuery()
    const favoriteMutation = useFavoriteTrackMutation()
    const removing = ref(false)
    const actionError = ref('')
    const removedLocalId = ref<string | null>(null)
    const {
        error: analysisActionError,
        isAdmin,
        deletingKey,
        deleteTrackPermanently: deleteFromDb,
    } = useTrackAnalysisActions()

    const track = computed<FavoriteTrackProgress | null>(() => {
        const id = trackId()
        return (
            (favoritesQuery.data.value?.tracks ?? []).find((item) => item.deezerId === id) ?? null
        )
    })
    const loading = computed(() => favoritesQuery.isPending.value)
    const error = computed(() => {
        if (favoritesQuery.error.value) {
            return queryErrorMessage(favoritesQuery.error.value, 'Не удалось загрузить трек')
        }
        if (loading.value) return ''
        if (!track.value && removedLocalId.value !== trackId()) {
            return 'Трек не найден'
        }
        return ''
    })

    async function removeTrack(): Promise<boolean> {
        const current = track.value
        if (!current || removing.value) return false
        removing.value = true
        actionError.value = ''
        try {
            await favoriteMutation.mutateAsync({
                action: 'remove',
                deezerId: current.deezerId,
            })
            removedLocalId.value = current.deezerId
            return true
        } catch (reason) {
            actionError.value = queryErrorMessage(reason, 'Не удалось удалить трек')
            return false
        } finally {
            removing.value = false
        }
    }

    async function deleteTrackPermanently(): Promise<boolean> {
        const current = track.value
        if (!current) return false
        const deleted = await deleteFromDb(current)
        if (deleted) removedLocalId.value = current.deezerId
        return deleted
    }

    watch(trackId, () => {
        actionError.value = ''
        removedLocalId.value = null
    })

    return {
        track,
        loading,
        error,
        removing,
        actionError: computed(() => actionError.value || analysisActionError.value),
        isAdmin,
        deletingKey,
        removeTrack,
        deleteTrackPermanently,
    }
}
