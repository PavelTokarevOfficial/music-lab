<script setup lang="ts">
import { ArtistGrid } from '@/entities/artist'
import { useHomeArtistsList } from '../model/use-home-catalog'
import { useLibraryArtistsList } from '../model/use-library-catalog'
import type { CatalogSource } from '../model/types'
import CatalogListShell from './CatalogListShell.vue'

const props = defineProps<{
    source: CatalogSource
}>()

const {
    artists: homeArtists,
    loading: homeLoading,
    loadingMore: homeLoadingMore,
    error: homeError,
    loadMoreError: homeLoadMoreError,
    hasMore: homeHasMore,
    reload: reloadHome,
    loadMore: loadMoreHome,
} = useHomeArtistsList(() => props.source === 'home')

const {
    artists: libraryArtists,
    loading: libraryLoading,
    loadingMore: libraryLoadingMore,
    error: libraryError,
    loadMoreError: libraryLoadMoreError,
    hasMore: libraryHasMore,
    reload: reloadLibrary,
    loadMore: loadMoreLibrary,
    actionError: libraryActionError,
    removeArtist,
} = useLibraryArtistsList(() => props.source === 'library')
</script>

<template>
    <CatalogListShell
        title="Артисты"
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
        <template v-if="source === 'home'">
            <ArtistGrid
                :artists="homeArtists"
                link-base="/artists"
                empty-text="Нет артистов в чарте."
            />
        </template>
        <template v-else>
            <p
                v-if="libraryActionError"
                class="mb-4 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                {{ libraryActionError }}
            </p>
            <ArtistGrid
                :artists="libraryArtists"
                link-base="/music/artists"
                empty-text="Нет избранных артистов."
                @toggle-favorite="removeArtist"
            />
        </template>
    </CatalogListShell>
</template>
