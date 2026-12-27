<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Flag, ListMusic } from '@lucide/vue'
import { ScrollToTopButton } from '@/shared/ui/scroll-to-top'

const sections = [
    { to: '/settings/tracks', label: 'Все треки', icon: ListMusic },
    { to: '/settings/feature-flags', label: 'Фичефлаги', icon: Flag },
]

const route = useRoute()

function isSectionActive(path: string): boolean {
    return route.path === path || route.path.startsWith(`${path}/`)
}
const contentPane = ref<HTMLElement | null>(null)

watch(
    () => route.path,
    () => {
        const pane = contentPane.value
        if (!pane) return
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        pane.scrollTo({ top: 0, left: 0, behavior: reduceMotion ? 'auto' : 'smooth' })
    }
)
</script>

<template>
    <main class="h-screen bg-zinc-900 px-4 pb-4 pt-20 text-zinc-100">
        <div
            class="mx-auto flex h-full w-full flex-col overflow-hidden rounded-2xl border border-zinc-700/70 bg-zinc-900/60 sm:flex-row"
        >
            <aside
                class="shrink-0 border-b border-zinc-700/70 bg-zinc-800/40 p-4 sm:w-56 sm:border-b-0 sm:border-r"
            >
                <p class="px-3 pb-3 text-xs font-medium uppercase tracking-wide text-zinc-500">
                    Настройки
                </p>
                <nav class="flex flex-wrap gap-1 sm:flex-col">
                    <RouterLink
                        v-for="section in sections"
                        :key="section.to"
                        :to="section.to"
                        :class="
                            isSectionActive(section.to)
                                ? 'bg-amber-500 text-zinc-950 hover:bg-amber-500 hover:text-zinc-950'
                                : 'text-zinc-300 hover:bg-amber-400/15 hover:text-amber-300'
                        "
                        class="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
                    >
                        <component
                            :is="section.icon"
                            :size="16"
                        />
                        {{ section.label }}
                    </RouterLink>
                </nav>
            </aside>
            <section
                ref="contentPane"
                class="min-h-0 min-w-0 flex-1 overflow-y-auto p-5 sm:p-6"
            >
                <RouterView />
            </section>
        </div>
        <ScrollToTopButton :container="contentPane" />
    </main>
</template>
