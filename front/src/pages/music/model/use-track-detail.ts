import { computed, onMounted, ref, watch } from 'vue'
import {
    fetchFavorites,
    removeFavoriteTrack,
    useMusicRealtime,
    type FavoriteTrackProgress,
    type MusicSnapshot,
} from '@/shared/api'
import { useTrackAnalysisActions } from './use-track-analysis-actions'

export function useTrackDetail(trackId: () => string) {
    const track = ref<FavoriteTrackProgress | null>(null)
    const loading = ref(true)
    const error = ref('')
    const removing = ref(false)
    const actionError = ref('')
    const {
        error: analysisActionError,
        isAdmin,
        deletingKey,
        deleteTrackPermanently: deleteFromDb,
    } = useTrackAnalysisActions()

    function applyTrack(updated: FavoriteTrackProgress) {
        if (track.value && updated.deezerId === track.value.deezerId) {
            track.value = { ...track.value, ...updated }
        }
    }

    function applySnapshot(snapshot: MusicSnapshot) {
        const found = snapshot.tracks.find((item) => item.deezerId === trackId())
        if (found) track.value = found
    }

    useMusicRealtime({
        onSnapshot: applySnapshot,
        onTrack: applyTrack,
    })

    async function load() {
        loading.value = true
        error.value = ''
        actionError.value = ''
        track.value = null
        try {
            const result = await fetchFavorites()
            const found = (result.tracks ?? []).find((item) => item.deezerId === trackId())
            if (!found) throw new Error('Трек не найден')
            track.value = found
        } catch (reason) {
            error.value = reason instanceof Error ? reason.message : 'Не удалось загрузить трек'
        } finally {
            loading.value = false
        }
    }

    async function removeTrack(): Promise<boolean> {
        const current = track.value
        if (!current || removing.value) return false
        removing.value = true
        actionError.value = ''
        try {
            await removeFavoriteTrack(current.deezerId)
            return true
        } catch (reason) {
            actionError.value =
                reason instanceof Error ? reason.message : 'Не удалось удалить трек'
            return false
        } finally {
            removing.value = false
        }
    }

    async function deleteTrackPermanently(): Promise<boolean> {
        const current = track.value
        if (!current) return false
        const deleted = await deleteFromDb(current)
        if (deleted) track.value = null
        return deleted
    }

    onMounted(() => {
        void load()
    })
    watch(trackId, load)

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
