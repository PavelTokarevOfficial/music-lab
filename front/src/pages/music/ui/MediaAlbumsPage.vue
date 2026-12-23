<script setup lang="ts">
import { MediaGrid } from '@/shared/ui/media-grid'
import { useHomeAlbumsList } from '../model/use-home-catalog'
import { useLibraryAlbumsList } from '../model/use-library-catalog'
import type { CatalogSource } from '../model/types'
import CatalogListShell from './CatalogListShell.vue'

const props = defineProps<{
    source: CatalogSource
}>()

const {
    albumItems: homeAlbumItems,
    loading: homeLoading,
    loadingMore: homeLoadingMore,
    error: homeError,
    loadMoreError: homeLoadMoreError,
    hasMore: homeHasMore,
    reload: reloadHome,
    loadMore: loadMoreHome,
} = useHomeAlbumsList(() => props.source === 'home')

const {
    albumItems: libraryAlbumItems,
    loading: libraryLoading,
    loadingMore: libraryLoadingMore,
    error: libraryError,
    loadMoreError: libraryLoadMoreError,
    hasMore: libraryHasMore,
    reload: reloadLibrary,
    loadMore: loadMoreLibrary,
} = useLibraryAlbumsList(() => props.source === 'library')
</script>

<template>
    <CatalogListShell
        title="Альбомы"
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
            :items="homeAlbumItems"
            empty-text="Нет альбомов в чарте."
        />
        <MediaGrid
            v-else
            :items="libraryAlbumItems"
            empty-text="Нет альбомов в медиатеке."
        />
    </CatalogListShell>
</template>
