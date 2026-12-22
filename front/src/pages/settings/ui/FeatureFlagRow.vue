<script setup lang="ts">
import { Check, ChevronDown, LoaderCircle, Trash, X } from '@lucide/vue'
import { Input } from '@/shared/ui/input'
import { TableCell, TableRow } from '@/shared/ui/table'
import type { FeatureFlag, FeatureFlagType } from '../api/feature-flags'

const props = withDefaults(
    defineProps<{
        draft: FeatureFlag
        saving?: boolean
        mode?: 'edit' | 'create'
    }>(),
    { saving: false, mode: 'edit' }
)

const emit = defineEmits<{
    save: []
    remove: []
    cancel: []
}>()

function onTypeChange(event: Event) {
    const type = (event.target as HTMLSelectElement).value as FeatureFlagType
    props.draft.type = type
    if (type === 'boolean') {
        const current = props.draft.value.trim().toLowerCase()
        props.draft.value = current === 'true' || current === '1' ? 'true' : 'false'
    } else if (type === 'number') {
        const trimmed = props.draft.value.trim()
        props.draft.value = trimmed !== '' && Number.isFinite(Number(trimmed)) ? trimmed : '0'
    }
}

function onToggleBoolean(event: Event) {
    props.draft.value = (event.target as HTMLInputElement).checked ? 'true' : 'false'
}
</script>

<template>
    <TableRow class="border-zinc-700 hover:bg-zinc-700/40">
        <TableCell class="min-w-44 align-top">
            <Input
                :model-value="draft.name"
                @update:model-value="(value) => (draft.name = String(value))"
                placeholder="Название"
                class="border-zinc-700 bg-zinc-950 text-zinc-100 placeholder:text-zinc-500"
            />
        </TableCell>
        <TableCell class="min-w-64 align-top">
            <Input
                :model-value="draft.description"
                @update:model-value="(value) => (draft.description = String(value))"
                placeholder="Описание"
                class="border-zinc-700 bg-zinc-950 text-zinc-100 placeholder:text-zinc-500"
            />
        </TableCell>
        <TableCell class="min-w-52 align-top">
            <Input
                :model-value="draft.key"
                @update:model-value="(value) => (draft.key = String(value))"
                placeholder="ключ_поля"
                class="border-zinc-700 bg-zinc-950 font-mono text-xs text-zinc-100 placeholder:text-zinc-500"
            />
        </TableCell>
        <TableCell class="min-w-32 align-top">
            <div class="relative">
                <select
                    :value="draft.type"
                    @change="onTypeChange"
                    class="h-9 w-full appearance-none rounded-md border border-zinc-700 bg-zinc-950 pl-3 pr-9 py-1 text-sm text-zinc-100 outline-none focus:border-amber-500"
                    aria-label="Тип поля"
                >
                    <option value="string">Строка</option>
                    <option value="number">Число</option>
                    <option value="boolean">Чекбокс</option>
                </select>
                <ChevronDown
                    :size="16"
                    class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400"
                />
            </div>
        </TableCell>
        <TableCell class="min-w-44 align-top">
            <div
                v-if="draft.type === 'boolean'"
                class="flex h-9 items-center gap-2"
            >
                <input
                    type="checkbox"
                    :checked="draft.value === 'true'"
                    @change="onToggleBoolean"
                    class="size-4 accent-amber-500"
                    aria-label="Значение чекбокса"
                />
                <span class="text-xs text-zinc-400">
                    {{ draft.value === 'true' ? 'Включено' : 'Выключено' }}
                </span>
            </div>
            <Input
                v-else-if="draft.type === 'number'"
                type="number"
                step="any"
                :model-value="draft.value"
                @update:model-value="(value) => (draft.value = String(value))"
                placeholder="0"
                class="border-zinc-700 bg-zinc-950 font-mono text-xs text-zinc-100 placeholder:text-zinc-500"
            />
            <Input
                v-else
                type="text"
                :model-value="draft.value"
                @update:model-value="(value) => (draft.value = String(value))"
                placeholder="Значение"
                class="border-zinc-700 bg-zinc-950 font-mono text-xs text-zinc-100 placeholder:text-zinc-500"
            />
        </TableCell>
        <TableCell class="w-24 align-top">
            <div class="flex items-center gap-1">
                <button
                    type="button"
                    @click="emit('save')"
                    :disabled="saving"
                    :title="mode === 'create' ? 'Добавить' : 'Сохранить'"
                    :aria-label="mode === 'create' ? 'Добавить' : 'Сохранить'"
                    class="inline-flex size-8 items-center justify-center rounded-md text-emerald-400 transition-colors hover:bg-emerald-400/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                    <LoaderCircle
                        v-if="saving"
                        :size="16"
                        class="animate-spin"
                    />
                    <Check
                        v-else
                        :size="16"
                    />
                </button>
                <button
                    v-if="mode === 'create'"
                    type="button"
                    @click="emit('cancel')"
                    :disabled="saving"
                    title="Отмена"
                    aria-label="Отмена"
                    class="inline-flex size-8 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-700/60 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                    <X :size="16" />
                </button>
                <button
                    v-else
                    type="button"
                    @click="emit('remove')"
                    :disabled="saving"
                    title="Удалить"
                    aria-label="Удалить"
                    class="inline-flex size-8 items-center justify-center rounded-md text-red-400 transition-colors hover:bg-red-400/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                    <Trash :size="16" />
                </button>
            </div>
        </TableCell>
    </TableRow>
</template>
