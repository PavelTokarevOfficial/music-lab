<script setup lang="ts">
import { MediaGrid } from '@/shared/ui/media-grid'
import { useHomeChartsList } from '../model/use-home-catalog'
import { useLibraryPlaylistsList } from '../model/use-library-catalog'
import type { CatalogSource } from '../model/types'
import CatalogListShell from './CatalogListShell.vue'

const props = defineProps<{
    source: CatalogSource
}>()

const {
    chartItems: homeChartItems,
    loading: homeLoading,
    loadingMore: homeLoadingMore,
    error: homeError,
    loadMoreError: homeLoadMoreError,
    hasMore: homeHasMore,
    reload: reloadHome,
    loadMore: loadMoreHome,
} = useHomeChartsList(() => props.source === 'home')

const {
    playlistItems: libraryPlaylistItems,
    loading: libraryLoading,
    loadingMore: libraryLoadingMore,
    error: libraryError,
    loadMoreError: libraryLoadMoreError,
    hasMore: libraryHasMore,
    reload: reloadLibrary,
    loadMore: loadMoreLibrary,
} = useLibraryPlaylistsList(() => props.source === 'library')
</script>

<template>
    <CatalogListShell
        :title="source === 'home' ? 'Чарты' : 'Плейлисты'"
        :back-to="source === 'home' ? '/' : '/music'"
        :back-label="source === 'home' ? '← Назад на главную' : '← Назад к медиатеке'"
        :loading="source === 'home' ? homeLoading : libraryLoading"
        :error="source === 'home' ? homeError : libraryError"
        :loading-more="source === 'home' ? homeLoadingMore : libraryLoadingMore"
        :has-more="source === 'home' ? homeHasMore : libraryHasMore"
        :load-more-error="source === 'home' ? homeLoadMoreError : libraryLoadMoreError"
        @retry="source === 'home' ? reloadHome() : reloadLibrary()"
        @load-more="source === 'home' ? loadMoreHome() : loadMoreLibrary()"
    >
        <MediaGrid
            v-if="source === 'home'"
            :items="homeChartItems"
            empty-text="Нет чартов."
        />
        <MediaGrid
            v-else
            :items="libraryPlaylistItems"
            empty-text="Нет плейлистов в медиатеке."
        />
    </CatalogListShell>
</template>
