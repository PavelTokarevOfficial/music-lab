<script setup lang="ts">
import { LoaderCircle, RotateCcw } from '@lucide/vue'
import { Button } from '@/shared/ui/button'

withDefaults(
    defineProps<{
        pending?: boolean
        disabled?: boolean
    }>(),
    {
        pending: false,
        disabled: false,
    }
)

const emit = defineEmits<{
    retryFailedDownloads: []
}>()
</script>

<template>
    <div
        class="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-700/70 bg-zinc-900/50 p-2"
        role="toolbar"
        aria-label="Действия с треками"
    >
        <Button
            type="button"
            variant="outline"
            size="sm"
            class="border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 hover:text-zinc-100"
            :disabled="disabled || pending"
            @click="emit('retryFailedDownloads')"
        >
            <LoaderCircle
                v-if="pending"
                :size="15"
                class="animate-spin"
            />
            <RotateCcw
                v-else
                :size="15"
            />
            Повтор скачивания
        </Button>
    </div>
</template>
