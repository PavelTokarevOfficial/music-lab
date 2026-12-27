<script setup lang="ts">
import { DatabaseZap, EllipsisVertical, Trash2 } from '@lucide/vue'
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
        isAdmin?: boolean
        showRemove?: boolean
        triggerClass?: string
    }>(),
    {
        disabled: false,
        isAdmin: false,
        showRemove: true,
        triggerClass: '',
    }
)

const emit = defineEmits<{
    remove: []
    deletePermanently: []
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
            class="w-52 border-white/10 bg-zinc-900 text-zinc-100"
        >
            <DropdownMenuItem
                v-if="showRemove"
                variant="destructive"
                @select="emit('remove')"
            >
                <Trash2 :size="16" />
                Удалить
            </DropdownMenuItem>
            <DropdownMenuItem
                v-if="isAdmin"
                variant="destructive"
                @select="emit('deletePermanently')"
            >
                <DatabaseZap :size="16" />
                Удалить из базы
            </DropdownMenuItem>
        </DropdownMenuContent>
    </DropdownMenu>
</template>
