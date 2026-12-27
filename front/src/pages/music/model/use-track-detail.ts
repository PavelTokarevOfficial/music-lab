import { computed, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import {
    fetchAdminTrack,
    musicKeys,
    queryErrorMessage,
    useFavoriteTrackMutation,
    useFavoritesQuery,
    type FavoriteTrackProgress,
} from '@/shared/api'
import { useTrackAnalysisActions } from './use-track-analysis-actions'

export interface TrackDetailOptions {
    admin?: () => boolean
}

export function useTrackDetail(trackId: () => string, options: TrackDetailOptions = {}) {
    const queryClient = useQueryClient()
    const adminMode = computed(() => options.admin?.() ?? false)
    const favoritesQuery = useFavoritesQuery({ enabled: () => !adminMode.value })
    const adminTrackQuery = useQuery({
        queryKey: computed(() => musicKeys.adminTrack(trackId())),
        queryFn: () => fetchAdminTrack(trackId()),
        enabled: adminMode,
    })
    const favoriteMutation = useFavoriteTrackMutation()
    const removing = ref(false)
    const actionError = ref('')
    const removedLocalId = ref<string | null>(null)
    const {
        error: analysisActionError,
        isAdmin: authIsAdmin,
        deletingKey,
        deleteTrackPermanently: deleteFromDb,
    } = useTrackAnalysisActions()

    const isAdmin = computed(() => adminMode.value || authIsAdmin.value)
    const track = computed<FavoriteTrackProgress | null>(() => {
        const id = trackId()
        if (adminMode.value) return adminTrackQuery.data.value ?? null
        return (
            (favoritesQuery.data.value?.tracks ?? []).find((item) => item.deezerId === id) ?? null
        )
    })
    const loading = computed(() =>
        adminMode.value ? adminTrackQuery.isPending.value : favoritesQuery.isPending.value
    )
    const error = computed(() => {
        if (removedLocalId.value === trackId()) return ''
        if (adminMode.value) {
            if (adminTrackQuery.error.value) {
                const message = queryErrorMessage(
                    adminTrackQuery.error.value,
                    'Не удалось загрузить трек'
                )
                return message === 'Track not found' ? 'Трек не найден' : message
            }
        } else if (favoritesQuery.error.value) {
            return queryErrorMessage(favoritesQuery.error.value, 'Не удалось загрузить трек')
        }
        if (loading.value) return ''
        if (!track.value) return 'Трек не найден'
        return ''
    })

    async function removeTrack(): Promise<boolean> {
        if (adminMode.value) return false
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
        if (deleted) {
            removedLocalId.value = current.deezerId
            if (adminMode.value) {
                await queryClient.invalidateQueries({ queryKey: musicKeys.adminTracksPrefix() })
            }
        }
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
