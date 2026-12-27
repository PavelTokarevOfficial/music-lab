import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
    deleteTrackCompletely,
    fetchAdminTracks,
    retryAdminTrack,
    setAdminTrackAnalysis,
    type AnalysisKind,
    type FavoriteTrackProgress,
    type QueueStats,
} from '@/shared/api'
import type { TrackQueueStatsData } from '@/entities/track'
import { useInfiniteScroll } from '@/shared/lib/use-infinite-scroll'
import { usePaginatedList } from '@/shared/lib/use-paginated-list'
import { usePlayerStore } from '@/widgets/player'

const PAGE_LIMIT = 20
const SEARCH_DEBOUNCE_MS = 300

export function useAdminTracks() {
    const player = usePlayerStore()
    const search = ref('')
    const queue = ref<QueueStats | null>(null)
    const actionError = ref('')
    const pendingAnalysisKey = ref<string | null>(null)
    const deletingKey = ref<string | null>(null)
    const sentinel = ref<HTMLElement | null>(null)

    const list = usePaginatedList<FavoriteTrackProgress>(
        async (offset) => {
            const response = await fetchAdminTracks({
                index: offset,
                limit: PAGE_LIMIT,
                q: search.value.trim() || undefined,
            })
            queue.value = response.queue
            return { items: response.items, hasMore: response.hasMore }
        },
        { errorMessage: 'Не удалось загрузить треки' }
    )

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
    watch(search, () => {
        if (searchTimer) clearTimeout(searchTimer)
        searchTimer = setTimeout(() => {
            searchTimer = null
            void list.reload()
        }, SEARCH_DEBOUNCE_MS)
    })
    onBeforeUnmount(() => {
        if (searchTimer) clearTimeout(searchTimer)
    })

    function setSentinel(element: unknown) {
        sentinel.value = element instanceof HTMLElement ? element : null
    }

    const stats = computed<TrackQueueStatsData | null>(() => {
        const current = queue.value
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

    function updateTrackLocal(updated: FavoriteTrackProgress) {
        list.items.value = list.items.value.map((item) =>
            item.deezerId === updated.deezerId ? { ...item, ...updated } : item
        )
    }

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
            updateTrackLocal(await setAdminTrackAnalysis(track.deezerId, kind, 'start'))
        } catch (reason) {
            actionError.value =
                reason instanceof Error ? reason.message : 'Не удалось запустить анализ'
        } finally {
            pendingAnalysisKey.value = null
        }
    }

    async function retryDownload(track: FavoriteTrackProgress) {
        if (pendingAnalysisKey.value) return
        pendingAnalysisKey.value = `${track.deezerId}:download`
        actionError.value = ''
        try {
            updateTrackLocal(await retryAdminTrack(track.deezerId))
        } catch (reason) {
            actionError.value =
                reason instanceof Error ? reason.message : 'Не удалось повторить скачивание'
        } finally {
            pendingAnalysisKey.value = null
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
            await deleteTrackCompletely(track.deezerId)
            list.items.value = list.items.value.filter(
                (item) => item.deezerId !== track.deezerId
            )
            await list.reload()
        } catch (reason) {
            actionError.value =
                reason instanceof Error ? reason.message : 'Не удалось удалить трек из базы'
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
        pendingAnalysisKey,
        deletingKey,
        currentTrackId,
        isPlaying,
        playTrack,
        pauseTrack,
        startAnalysis,
        retryDownload,
        deleteTrackPermanently,
    }
}
