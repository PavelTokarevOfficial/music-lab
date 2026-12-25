<script setup lang="ts">
import { Skeleton } from '@/shared/ui/skeleton'

const lines = [
    'w-3/4',
    'w-2/3',
    'w-4/5',
    'w-1/2',
    'w-3/4',
    'w-3/5',
    'w-4/5',
    'w-2/3',
    'w-1/2',
    'w-3/4',
]
</script>

<template>
    <div
        class="space-y-3.5"
        aria-hidden="true"
    >
        <Skeleton
            v-for="(width, index) in lines"
            :key="index"
            class="h-4"
            :class="width"
        />
    </div>
</template>
