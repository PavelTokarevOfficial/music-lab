<script setup lang="ts">
import { MediaGrid } from '@/shared/ui/media-grid'
import { useHomeGenresList } from '../model/use-home-catalog'
import CatalogListShell from './CatalogListShell.vue'

const {
    genreItems,
    loading,
    loadingMore,
    error,
    loadMoreError,
    hasMore,
    reload,
    loadMore,
} = useHomeGenresList()
</script>

<template>
    <CatalogListShell
        title="Жанры"
        back-to="/"
        back-label="← Назад на главную"
        :loading="loading"
        :error="error"
        :loading-more="loadingMore"
        :has-more="hasMore"
        :load-more-error="loadMoreError"
        @retry="reload"
        @load-more="loadMore"
    >
        <MediaGrid
            :items="genreItems"
            empty-text="Нет жанров."
        />
    </CatalogListShell>
</template>
