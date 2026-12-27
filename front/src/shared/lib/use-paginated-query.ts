import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import { useInfiniteQuery, useQueryClient } from '@tanstack/vue-query'

export interface PaginatedPage<T> {
    items: T[]
    hasMore: boolean
}

export interface UsePaginatedQueryOptions<TPage extends PaginatedPage<unknown>> {
    queryKey: MaybeRefOrGetter<readonly unknown[]>
    fetchPage: (offset: number) => Promise<TPage>
    enabled?: MaybeRefOrGetter<boolean>
    errorMessage?: string
}

function errorText(reason: unknown, fallback: string): string {
    return reason instanceof Error ? reason.message : fallback
}

export function usePaginatedQuery<TPage extends PaginatedPage<unknown>>(
    options: UsePaginatedQueryOptions<TPage>
) {
    const queryClient = useQueryClient()
    const queryKey = computed(() => toValue(options.queryKey))
    const enabled = computed(() => toValue(options.enabled ?? true))
    const fallbackError = options.errorMessage ?? 'Не удалось загрузить список'

    const query = useInfiniteQuery({
        queryKey,
        queryFn: ({ pageParam }) => options.fetchPage(pageParam),
        initialPageParam: 0,
        getNextPageParam: (lastPage, allPages) => {
            if (!lastPage.hasMore) return undefined
            return allPages.reduce((total, page) => total + page.items.length, 0)
        },
        enabled,
    })

    const items = computed(
        () => (query.data.value?.pages.flatMap((page) => page.items) ?? []) as TPage['items']
    ) as ComputedRef<TPage['items']>
    const lastPage = computed<TPage | null>(() => {
        const pages = query.data.value?.pages
        return pages?.length ? pages[pages.length - 1] : null
    })
    const loading = computed(() => enabled.value && query.isPending.value)
    const loadingMore = query.isFetchingNextPage
    const error = computed(() => {
        if (!enabled.value) return ''
        if (query.isError.value && !query.isFetchNextPageError.value) {
            return errorText(query.error.value, fallbackError)
        }
        return ''
    })
    const loadMoreError = computed(() =>
        query.isFetchNextPageError.value ? errorText(query.error.value, fallbackError) : ''
    )
    const hasMore = computed(() => query.hasNextPage.value)

    async function reload() {
        await queryClient.resetQueries({ queryKey: queryKey.value, exact: true })
    }

    async function loadMore() {
        if (loading.value || loadingMore.value || !hasMore.value) return
        await query.fetchNextPage()
    }

    return {
        items,
        lastPage,
        loading,
        loadingMore,
        error,
        loadMoreError,
        hasMore,
        reload,
        loadMore,
    }
}
