import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
    fetchAdminTracks,
    musicKeys,
    queryErrorMessage,
    retryFailedAdminTrackDownloads,
    useAdminTrackAnalysisMutation,
    useDeleteTrackMutation,
    useRetryAdminTrackMutation,
    type AdminTracksResponse,
    type AnalysisKind,
    type FavoriteTrackProgress,
} from '@/shared/api'
import type { TrackQueueStatsData } from '@/entities/track'
import { useInfiniteScroll } from '@/shared/lib/use-infinite-scroll'
import { usePaginatedQuery } from '@/shared/lib/use-paginated-query'
import { usePlayerStore } from '@/widgets/player'

const PAGE_LIMIT = 20
const SEARCH_DEBOUNCE_MS = 300

export function useAdminTracks() {
    const player = usePlayerStore()
    const search = ref('')
    const appliedSearch = ref('')
    const actionError = ref('')
    const retryingFailedDownloads = ref(false)
    const pendingAnalysisKey = ref<string | null>(null)
    const deletingKey = ref<string | null>(null)
    const sentinel = ref<HTMLElement | null>(null)
    const analysisMutation = useAdminTrackAnalysisMutation()
    const retryMutation = useRetryAdminTrackMutation()
    const deleteMutation = useDeleteTrackMutation()

    const list = usePaginatedQuery<AdminTracksResponse>({
        queryKey: computed(() => musicKeys.adminTracks(PAGE_LIMIT, appliedSearch.value)),
        fetchPage: (offset) =>
            fetchAdminTracks({
                index: offset,
                limit: PAGE_LIMIT,
                q: appliedSearch.value || undefined,
            }),
        errorMessage: 'Не удалось загрузить треки',
    })

    useInfiniteScroll(
        sentinel,
        () => {
            void list.loadMore()
        },
        () =>
            !list.loading.value &&
            !list.error.value &&
            !list.loadingMore.value &&
            !list.loadMoreError.value &&
            list.hasMore.value
    )

    let searchTimer: ReturnType<typeof setTimeout> | null = null
    watch(search, (value) => {
        if (searchTimer) clearTimeout(searchTimer)
        searchTimer = setTimeout(() => {
            searchTimer = null
            appliedSearch.value = value.trim()
        }, SEARCH_DEBOUNCE_MS)
    })
    onBeforeUnmount(() => {
        if (searchTimer) clearTimeout(searchTimer)
    })

    function setSentinel(element: unknown) {
        sentinel.value = element instanceof HTMLElement ? element : null
    }

    const stats = computed<TrackQueueStatsData | null>(() => {
        const current = list.lastPage.value?.queue ?? null
        if (!current) return null
        return {
            total: current.total,
            queued: current.queued,
            downloading: current.downloading,
            downloaded: current.downloaded,
            analyzing: current.analyzing,
            completed: current.completed,
            failed: current.failed,
            stopped: current.stopped ?? 0,
            remaining: current.remaining,
        }
    })
    const currentTrackId = computed(() => player.currentTrack?.deezerId ?? null)
    const isPlaying = computed(() => player.isPlaying)

    function playTrack(track: FavoriteTrackProgress) {
        player.playFromQueue(list.items.value, track)
    }

    function pauseTrack() {
        if (player.isPlaying) player.toggle()
    }

    async function startAnalysis(track: FavoriteTrackProgress, kind: AnalysisKind) {
        if (pendingAnalysisKey.value) return
        pendingAnalysisKey.value = `${track.deezerId}:${kind}`
        actionError.value = ''
        try {
            await analysisMutation.mutateAsync({
                deezerId: track.deezerId,
                kind,
                action: 'start',
            })
        } catch (reason) {
            actionError.value = queryErrorMessage(reason, 'Не удалось запустить анализ')
        } finally {
            pendingAnalysisKey.value = null
        }
    }

    async function retryDownload(track: FavoriteTrackProgress) {
        if (pendingAnalysisKey.value) return
        pendingAnalysisKey.value = `${track.deezerId}:download`
        actionError.value = ''
        try {
            await retryMutation.mutateAsync(track.deezerId)
        } catch (reason) {
            actionError.value = queryErrorMessage(reason, 'Не удалось повторить скачивание')
        } finally {
            pendingAnalysisKey.value = null
        }
    }

    async function retryFailedDownloads() {
        if (retryingFailedDownloads.value) return
        retryingFailedDownloads.value = true
        actionError.value = ''
        try {
            const result = await retryFailedAdminTrackDownloads()
            if (result.retried > 0) await list.reload()
        } catch (reason) {
            actionError.value = queryErrorMessage(reason, 'Не удалось повторить скачивание')
        } finally {
            retryingFailedDownloads.value = false
        }
    }

    async function deleteTrackPermanently(track: FavoriteTrackProgress) {
        if (deletingKey.value) return
        if (
            !window.confirm(
                `Удалить трек «${track.title}» из базы данных вместе с аудио и результатами анализа?`
            )
        ) {
            return
        }
        deletingKey.value = track.deezerId
        actionError.value = ''
        try {
            await deleteMutation.mutateAsync(track.deezerId)
            await list.reload()
        } catch (reason) {
            actionError.value = queryErrorMessage(reason, 'Не удалось удалить трек из базы')
        } finally {
            deletingKey.value = null
        }
    }

    return {
        items: list.items,
        loading: list.loading,
        loadingMore: list.loadingMore,
        error: list.error,
        loadMoreError: list.loadMoreError,
        hasMore: list.hasMore,
        reload: list.reload,
        loadMore: list.loadMore,
        setSentinel,
        search,
        stats,
        actionError,
        retryingFailedDownloads,
        pendingAnalysisKey,
        deletingKey,
        currentTrackId,
        isPlaying,
        playTrack,
        pauseTrack,
        startAnalysis,
        retryDownload,
        retryFailedDownloads,
        deleteTrackPermanently,
    }
}
