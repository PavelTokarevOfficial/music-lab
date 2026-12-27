import { QueryClient } from '@tanstack/vue-query'

const FIVE_MINUTES = 5 * 60 * 1000

export function createQueryClient(): QueryClient {
    return new QueryClient({
        defaultOptions: {
            queries: {
                staleTime: FIVE_MINUTES,
                gcTime: 30 * 60 * 1000,
                retry: false,
                refetchOnWindowFocus: false,
                refetchOnReconnect: false,
            },
            mutations: {
                retry: false,
            },
        },
    })
}

export const queryClient = createQueryClient()

export function resetQueryCache(): void {
    void queryClient.cancelQueries()
    queryClient.clear()
}
