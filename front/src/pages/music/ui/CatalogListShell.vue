<script setup lang="ts">
import { ref } from 'vue'
import { useInfiniteScroll } from '@/shared/lib/use-infinite-scroll'

const props = withDefaults(
    defineProps<{
        title: string
        backTo: string
        backLabel: string
        loading: boolean
        error: string
        loadingMore: boolean
        hasMore: boolean
        loadMoreError?: string
    }>(),
    {
        loadMoreError: '',
    }
)

const emit = defineEmits<{
    retry: []
    loadMore: []
}>()

const sentinel = ref<HTMLElement | null>(null)

useInfiniteScroll(
    sentinel,
    () => emit('loadMore'),
    () =>
        !props.loading &&
        !props.error &&
        !props.loadingMore &&
        !props.loadMoreError &&
        props.hasMore
)
</script>

<template>
    <main class="min-h-screen bg-zinc-900 px-4 pb-12 pt-24 text-zinc-100">
        <div class="mx-auto max-w-6xl">
            <RouterLink
                :to="backTo"
                class="text-sm text-amber-400 hover:underline"
            >
                {{ backLabel }}
            </RouterLink>
            <h1 class="mt-4 text-3xl font-bold">{{ title }}</h1>

            <p
                v-if="error"
                class="mt-8 flex flex-wrap items-center gap-3 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                <span>{{ error }}</span>
                <button
                    type="button"
                    @click="emit('retry')"
                    class="rounded-lg bg-red-900 px-3 py-1.5 text-sm font-medium text-red-100 transition-colors hover:bg-red-800"
                >
                    Повторить
                </button>
            </p>
            <p
                v-else-if="loading"
                class="mt-8 text-zinc-400"
            >
                Загрузка…
            </p>
            <template v-else>
                <div class="mt-8">
                    <slot />
                </div>
                <div
                    v-if="hasMore"
                    ref="sentinel"
                    class="py-6 text-center text-sm text-zinc-500"
                >
                    <template v-if="loadMoreError">
                        <span class="mr-3">{{ loadMoreError }}</span>
                        <button
                            type="button"
                            @click="emit('loadMore')"
                            class="text-amber-400 hover:underline"
                        >
                            Повторить
                        </button>
                    </template>
                    <template v-else-if="loadingMore">
                        Загрузка…
                    </template>
                </div>
            </template>
        </div>
    </main>
</template>
