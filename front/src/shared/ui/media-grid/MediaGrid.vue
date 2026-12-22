<script setup lang="ts">
import type { MediaGridItem } from './types'

defineProps<{
    items: MediaGridItem[]
    title?: string
    emptyText?: string
    loading?: boolean
    error?: string
}>()
</script>

<template>
    <section>
        <h2
            v-if="title"
            class="mb-4 text-sm font-semibold uppercase tracking-wide text-zinc-400"
        >
            {{ title }}
        </h2>
        <p
            v-if="error"
            class="mb-4 rounded-xl bg-red-950 px-4 py-3 text-red-200"
        >
            {{ error }}
        </p>
        <p
            v-if="loading"
            class="text-zinc-400"
        >
            Загрузка…
        </p>
        <template v-if="!loading && !error">
            <p
                v-if="!items.length && emptyText"
                class="rounded-xl bg-zinc-800 p-5 text-zinc-400"
            >
                {{ emptyText }}
            </p>
            <div
                v-else-if="items.length"
                class="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-5"
            >
                <article
                    v-for="item in items"
                    :key="item.id"
                    class="min-w-0"
                >
                    <div
                        class="flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl bg-zinc-800"
                    >
                        <img
                            v-if="item.image"
                            :src="item.image"
                            :alt="item.title"
                            class="h-full w-full object-cover"
                        />
                        <component
                            :is="item.icon"
                            v-else-if="item.icon"
                            :size="40"
                            class="text-zinc-600"
                        />
                    </div>
                    <div class="mt-2 truncate font-semibold">
                        {{ item.title }}
                    </div>
                    <div
                        v-if="item.subtitle"
                        class="truncate text-sm text-zinc-400"
                    >
                        {{ item.subtitle }}
                    </div>
                </article>
            </div>
        </template>
    </section>
</template>
