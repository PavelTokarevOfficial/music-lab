<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import { RouterLink } from 'vue-router'
import { Skeleton } from '@/shared/ui/skeleton'
import type { MediaGridItem } from './types'

withDefaults(
    defineProps<{
        items: MediaGridItem[]
        title?: string
        emptyText?: string
        loading?: boolean
        error?: string
        seeAllTo?: string
        seeAllButton?: boolean
        seeAllLabel?: string
    }>(),
    {
        title: '',
        emptyText: '',
        loading: false,
        error: '',
        seeAllTo: '',
        seeAllButton: false,
        seeAllLabel: 'Смотреть все',
    }
)

const emit = defineEmits<{
    seeAll: []
}>()

const skeletonItems = 10
</script>

<template>
    <section :aria-busy="loading">
        <template v-if="loading">
            <div
                v-if="title || seeAllTo || seeAllButton"
                class="mb-4 flex items-center justify-between gap-4"
            >
                <Skeleton
                    v-if="title"
                    class="h-5 w-32 max-w-[70%]"
                />
                <Skeleton
                    v-if="seeAllTo || seeAllButton"
                    class="h-8 w-28 rounded-full"
                />
            </div>
            <div
                class="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-5"
                aria-hidden="true"
            >
                <article
                    v-for="index in skeletonItems"
                    :key="index"
                    class="min-w-0"
                >
                    <Skeleton class="aspect-square w-full rounded-xl" />
                    <Skeleton class="mt-2 h-4 w-3/4" />
                    <Skeleton class="mt-1.5 h-3 w-1/2" />
                </article>
            </div>
            <span class="sr-only">Загрузка…</span>
        </template>
        <template v-else>
            <div
                v-if="title || seeAllTo || seeAllButton"
                class="mb-4 flex items-center justify-between gap-4"
            >
                <h2
                    v-if="title"
                    class="text-base font-semibold uppercase tracking-wide text-zinc-100"
                >
                    {{ title }}
                </h2>
                <button
                    v-if="seeAllButton"
                    type="button"
                    class="group inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-800/70 px-3 py-1.5 text-sm font-medium text-zinc-300 transition-colors hover:border-white/15 hover:bg-zinc-700/80 hover:text-zinc-100"
                    @click="emit('seeAll')"
                >
                    {{ seeAllLabel }}
                    <ChevronRight
                        :size="15"
                        class="transition-transform group-hover:translate-x-0.5"
                    />
                </button>
                <RouterLink
                    v-else-if="seeAllTo"
                    :to="seeAllTo"
                    class="group inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-800/70 px-3 py-1.5 text-sm font-medium text-zinc-300 transition-colors hover:border-white/15 hover:bg-zinc-700/80 hover:text-zinc-100"
                >
                    {{ seeAllLabel }}
                    <ChevronRight
                        :size="15"
                        class="transition-transform group-hover:translate-x-0.5"
                    />
                </RouterLink>
            </div>
            <p
                v-if="error"
                class="mb-4 rounded-xl bg-red-950 px-4 py-3 text-red-200"
            >
                {{ error }}
            </p>
            <template v-if="!error">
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
                        <component
                            :is="item.to ? RouterLink : item.href ? 'a' : 'div'"
                            :to="item.to || undefined"
                            :href="item.href || undefined"
                            :target="item.href ? '_blank' : undefined"
                            :rel="item.href ? 'noopener noreferrer' : undefined"
                            class="block"
                            :class="item.to || item.href ? 'group' : ''"
                        >
                            <div
                                class="flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl bg-zinc-800 transition-opacity group-hover:opacity-80"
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
                            <div
                                class="mt-2 truncate font-semibold"
                                :class="item.to || item.href ? 'group-hover:underline' : ''"
                            >
                                {{ item.title }}
                            </div>
                            <div
                                v-if="item.subtitle"
                                class="truncate text-sm text-zinc-400"
                            >
                                {{ item.subtitle }}
                            </div>
                        </component>
                    </article>
                </div>
            </template>
        </template>
    </section>
</template>
