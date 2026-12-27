<script setup lang="ts">
import { Skeleton } from '@/shared/ui/skeleton'

const rows = [
    { label: 'w-20', value: 'w-14' },
    { label: 'w-14', value: 'w-20' },
    { label: 'w-16', value: 'w-24' },
    { label: 'w-24', value: 'w-12' },
    { label: 'w-16', value: 'w-20' },
    { label: 'w-16', value: 'w-28' },
    { label: 'w-24', value: 'w-32' },
    { label: 'w-24', value: 'w-28' },
    { label: 'w-28', value: 'w-32' },
]
</script>

<template>
    <aside
        class="rounded-3xl border border-white/10 bg-zinc-950/45 p-5 backdrop-blur-xl sm:p-6"
        aria-hidden="true"
    >
        <Skeleton class="h-5 w-32" />
        <div class="mt-3 divide-y divide-white/5">
            <div
                v-for="(row, index) in rows"
                :key="index"
                class="flex items-center justify-between gap-4 py-3"
            >
                <Skeleton
                    class="h-4"
                    :class="row.label"
                />
                <Skeleton
                    class="h-4"
                    :class="row.value"
                />
            </div>
        </div>
    </aside>
</template>
