import { onMounted, ref, type Ref } from 'vue'

export interface PaginatedResponse<T> {
    items: T[]
    hasMore: boolean
}

export interface UsePaginatedListOptions {
    initialLoad?: boolean
    enabled?: () => boolean
    errorMessage?: string
}

export function usePaginatedList<T>(
    fetchPage: (offset: number) => Promise<PaginatedResponse<T>>,
    options: UsePaginatedListOptions = {}
) {
    const items = ref<T[]>([]) as Ref<T[]>
    const initiallyEnabled = options.initialLoad !== false && (options.enabled?.() ?? true)
    const loading = ref(initiallyEnabled)
    const loadingMore = ref(false)
    const error = ref('')
    const loadMoreError = ref('')
    const hasMore = ref(false)
    let generation = 0

    function errorText(reason: unknown): string {
        return reason instanceof Error
            ? reason.message
            : (options.errorMessage ?? 'Не удалось загрузить список')
    }

    async function loadInitial() {
        const current = ++generation
        loading.value = true
        loadingMore.value = false
        error.value = ''
        loadMoreError.value = ''
        items.value = []
        hasMore.value = false
        try {
            const page = await fetchPage(0)
            if (current !== generation) return
            items.value = page.items
            hasMore.value = page.hasMore
        } catch (reason) {
            if (current !== generation) return
            error.value = errorText(reason)
        } finally {
            if (current === generation) loading.value = false
        }
    }

    async function loadMore() {
        if (loading.value || loadingMore.value || !hasMore.value) return
        const current = generation
        loadingMore.value = true
        loadMoreError.value = ''
        try {
            const page = await fetchPage(items.value.length)
            if (current !== generation) return
            items.value = [...items.value, ...page.items]
            hasMore.value = page.hasMore
        } catch (reason) {
            if (current !== generation) return
            loadMoreError.value = errorText(reason)
        } finally {
            if (current === generation) loadingMore.value = false
        }
    }

    if (options.initialLoad !== false) {
        onMounted(() => {
            if (options.enabled?.() ?? true) void loadInitial()
        })
    }

    return {
        items,
        loading,
        loadingMore,
        error,
        loadMoreError,
        hasMore,
        reload: loadInitial,
        loadMore,
    }
}
