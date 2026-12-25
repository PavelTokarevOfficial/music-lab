<script setup lang="ts">
import { EllipsisVertical, Trash2 } from '@lucide/vue'
import { Button } from '@/shared/ui/button'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'

withDefaults(
    defineProps<{
        trackTitle: string
        disabled?: boolean
        triggerClass?: string
    }>(),
    {
        disabled: false,
        triggerClass: '',
    }
)

const emit = defineEmits<{
    remove: []
}>()
</script>

<template>
    <DropdownMenu>
        <DropdownMenuTrigger as-child>
            <Button
                variant="ghost"
                size="icon-sm"
                :class="[
                    'shrink-0 rounded-full text-zinc-400 hover:bg-zinc-700/70 hover:text-zinc-100',
                    triggerClass,
                ]"
                :disabled="disabled"
                :aria-label="`Действия с треком ${trackTitle}`"
            >
                <EllipsisVertical :size="18" />
            </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
            align="end"
            class="w-44 border-white/10 bg-zinc-900 text-zinc-100"
        >
            <DropdownMenuItem
                variant="destructive"
                @select="emit('remove')"
            >
                <Trash2 :size="16" />
                Удалить
            </DropdownMenuItem>
        </DropdownMenuContent>
    </DropdownMenu>
</template>
