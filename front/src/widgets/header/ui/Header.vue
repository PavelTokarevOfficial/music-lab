<script setup lang="ts">
import type { Component } from 'vue'
import { Home, Library, Settings } from '@lucide/vue'

interface NavLink {
    to: string
    label: string
    icon: Component
}

const links: NavLink[] = [
    { to: '/', label: 'Главная', icon: Home },
    { to: '/music', label: 'Медиатека', icon: Library },
    { to: '/settings', label: 'Настройки', icon: Settings },
]
</script>

<template>
    <header
        class="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4"
    >
        <nav
            class="pointer-events-auto flex items-center gap-1 rounded-full border border-white/10 bg-zinc-900/10 p-1.5 backdrop-blur-xs"
        >
            <RouterLink
                v-for="link in links"
                :key="link.to"
                :to="link.to"
                class="flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium text-zinc-300 transition-[color,background-color] duration-500 ease-out hover:bg-amber-400/15 hover:text-amber-300"
                active-class="bg-amber-500 text-zinc-950 hover:bg-amber-500 hover:text-zinc-950"
            >
                <component :is="link.icon" :size="18" />
                <span>{{ link.label }}</span>
            </RouterLink>
        </nav>
    </header>
</template>
