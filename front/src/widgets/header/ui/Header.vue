<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronLeft, UserRound } from '@lucide/vue'
import { useAuthStore } from '@/features/auth'
import { pushBackWithScrollRestore } from '@/shared/lib/route-scroll'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const links = computed(() => {
    const items = [
        { to: '/', label: 'Главная' },
        { to: '/music', label: 'Медиатека' },
    ]
    if (auth.isAdmin) items.push({ to: '/settings', label: 'Настройки' })
    return items
})
const backTo = computed(() => route.meta.backTo ?? '')
const backHistory = computed(() => route.meta.backHistory ?? false)
const hideHeader = computed(() => route.meta.hideHeader ?? false)

function hasPreviousPage() {
    const state = window.history.state as { back?: unknown } | null
    return typeof state?.back === 'string' && state.back.length > 0
}

function onBackClick(event: MouseEvent) {
    if (!backTo.value) return
    if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return

    event.preventDefault()
    if (backHistory.value && hasPreviousPage()) {
        router.back()
        return
    }
    void pushBackWithScrollRestore(router, backTo.value)
}
</script>

<template>
    <header
        v-if="!hideHeader"
        class="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4"
    >
        <nav
            class="pointer-events-auto flex items-center rounded-full border border-white/10 bg-zinc-900/10 p-1.5 backdrop-blur-xs"
        >
            <div
                class="flex shrink-0 items-center overflow-hidden transition-[width,margin-right] duration-1000 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
                :class="backTo ? 'mr-1 w-9' : 'mr-0 w-0'"
                :aria-hidden="!backTo"
            >
                <a
                    :href="backTo || undefined"
                    :tabindex="backTo ? undefined : -1"
                    class="flex size-9 shrink-0 items-center justify-center rounded-full text-amber-400 transition-[translate,transform] duration-1000 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-amber-400/20 hover:text-amber-300 focus-visible:bg-amber-400/20 focus-visible:text-amber-300 motion-reduce:transition-none"
                    :class="backTo ? 'translate-x-0' : '-translate-x-1.5'"
                    aria-label="Назад"
                    title="Назад"
                    @click="onBackClick"
                >
                    <ChevronLeft
                        :size="20"
                        class="-translate-x-px"
                    />
                </a>
            </div>
            <div class="flex items-center gap-1">
                <RouterLink
                    v-for="link in links"
                    :key="link.to"
                    :to="link.to"
                    class="rounded-full px-3.5 py-2 text-sm font-medium text-zinc-300 transition-[color,background-color] duration-500 ease-out hover:bg-amber-400/15 hover:text-amber-300"
                    active-class="bg-amber-500 text-zinc-950 hover:bg-amber-500 hover:text-zinc-950"
                >
                    {{ link.label }}
                </RouterLink>
            </div>
            <div
                v-if="auth.user"
                class="ml-1 flex items-center border-l border-white/10 pl-1.5"
            >
                <RouterLink
                    to="/profile"
                    class="flex size-9 items-center justify-center rounded-full text-zinc-300 transition-colors duration-500 ease-out hover:bg-amber-400/15 hover:text-amber-300"
                    exact-active-class="bg-amber-500 text-zinc-950 hover:bg-amber-500 hover:text-zinc-950"
                    aria-label="Профиль"
                    title="Профиль"
                >
                    <UserRound :size="18" />
                </RouterLink>
            </div>
        </nav>
    </header>
</template>
