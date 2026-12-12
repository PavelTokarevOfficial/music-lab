<script setup lang="ts">
import { ToastClose, ToastDescription, ToastRoot, ToastTitle, ToastViewport, useToastManager } from 'reka-ui'
import { X } from '@lucide/vue'

const { toasts } = useToastManager()
</script>

<template>
    <ToastViewport
        class="fixed bottom-0 right-0 z-[100] flex max-h-screen w-full flex-col gap-2 p-4 sm:max-w-sm"
        label="Notifications"
    >
        <ToastRoot
            v-for="item in toasts"
            :key="item.id"
            :toast="item"
            class="relative grid gap-1 rounded-lg border border-white/15 bg-slate-950 p-4 pr-10 text-white shadow-lg outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-80"
            :class="item.status === 'error' ? 'border-red-400/50' : item.status === 'success' ? 'border-emerald-400/50' : ''"
        >
            <ToastTitle class="text-sm font-semibold" />
            <ToastDescription class="text-sm text-white/70" />
            <ToastClose
                aria-label="Dismiss notification"
                class="absolute right-3 top-3 rounded p-1 text-white/60 hover:bg-white/10 hover:text-white"
            >
                <X class="size-4" />
            </ToastClose>
        </ToastRoot>
    </ToastViewport>
</template>
