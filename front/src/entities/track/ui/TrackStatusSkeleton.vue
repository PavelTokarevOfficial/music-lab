<script setup lang="ts">
import { Skeleton } from '@/shared/ui/skeleton'

const rows = ['w-24', 'w-36', 'w-40', 'w-44', 'w-20']
</script>

<template>
    <div
        class="space-y-3.5"
        aria-hidden="true"
    >
        <div
            v-for="(width, index) in rows"
            :key="index"
            class="space-y-2"
        >
            <div class="flex items-center gap-2.5">
                <Skeleton class="size-5 shrink-0 rounded-full" />
                <Skeleton
                    class="h-4"
                    :class="width"
                />
            </div>
            <div
                v-if="index === 1"
                class="ml-7 h-1.5 w-full max-w-56 overflow-hidden rounded-full bg-zinc-800"
            >
                <Skeleton class="h-full w-2/3 rounded-full" />
            </div>
        </div>
    </div>
</template>
