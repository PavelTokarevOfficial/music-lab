<script setup lang="ts">
import { ref } from 'vue'
import { ArrowDown, ArrowUp, ArrowUpDown, LoaderCircle, Plus, Search } from '@lucide/vue'
import {
    FlexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getSortedRowModel,
    useVueTable,
    type ColumnDef,
    type SortingState,
    type Updater,
} from '@tanstack/vue-table'
import FeatureFlagRow from './FeatureFlagRow.vue'
import { Input } from '@/shared/ui/input'
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import type { FeatureFlag } from '../api/feature-flags'
import { useFeatureFlags } from '../model/use-feature-flags'

const {
    flags,
    drafts,
    loading,
    error,
    notice,
    savingKey,
    adding,
    savingNew,
    newFlag,
    saveFlag,
    removeFlag,
    openAdd,
    cancelAdd,
    saveNew,
} = useFeatureFlags()

const search = ref('')
const sorting = ref<SortingState>([])

const columns: ColumnDef<FeatureFlag>[] = [
    { id: 'name', accessorKey: 'name', header: 'Название' },
    { id: 'description', accessorKey: 'description', header: 'Описание' },
    { id: 'key', accessorKey: 'key', header: 'Ключ' },
    { id: 'type', accessorKey: 'type', header: 'Тип' },
    { id: 'value', accessorKey: 'value', header: 'Значение' },
    {
        id: 'actions',
        header: 'Действия',
        enableSorting: false,
        enableGlobalFilter: false,
    },
]

const table = useVueTable({
    get data() {
        return flags.value
    },
    get columns() {
        return columns
    },
    getRowId: (row) => row.key,
    state: {
        get sorting() {
            return sorting.value
        },
        get globalFilter() {
            return search.value
        },
    },
    onSortingChange: (updater: Updater<SortingState>) => {
        sorting.value = typeof updater === 'function' ? updater(sorting.value) : updater
    },
    onGlobalFilterChange: (updater: Updater<string>) => {
        search.value = typeof updater === 'function' ? updater(search.value) : updater
    },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
})
</script>

<template>
    <div>
        <p
            v-if="error"
            class="mt-6 rounded-xl bg-red-950 px-4 py-3 text-red-200"
        >
            {{ error }}
        </p>
        <p
            v-if="notice"
            class="mt-6 rounded-xl bg-emerald-950 px-4 py-3 text-emerald-200"
        >
            {{ notice }}
        </p>
        <p
            v-if="loading"
            class="mt-6 flex items-center gap-2 text-zinc-400"
        >
            <LoaderCircle
                :size="16"
                class="animate-spin"
            />
            Загрузка…
        </p>

        <template v-else>
            <div class="mt-6 flex flex-wrap items-center justify-between gap-3">
                <h2 class="text-lg font-semibold">Фича-флаги</h2>
                <div class="relative w-full max-w-sm">
                    <Search
                        :size="16"
                        class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
                    />
                    <Input
                        :model-value="search"
                        @update:model-value="(value) => (search = String(value))"
                        placeholder="Поиск по полям"
                        class="border-zinc-700 bg-zinc-950 pl-9 text-zinc-100 placeholder:text-zinc-500"
                    />
                </div>
            </div>

            <div class="mt-4 overflow-hidden rounded-xl border border-zinc-700/70 bg-zinc-800">
                <Table class="min-w-[1080px] text-zinc-100">
                    <TableHeader>
                        <TableRow
                            v-for="headerGroup in table.getHeaderGroups()"
                            :key="headerGroup.id"
                            class="border-zinc-700 hover:bg-transparent"
                        >
                            <TableHead
                                v-for="header in headerGroup.headers"
                                :key="header.id"
                                class="px-3 text-zinc-400"
                                :class="
                                    header.column.getCanSort()
                                        ? 'cursor-pointer select-none hover:text-zinc-200'
                                        : ''
                                "
                                @click="header.column.getCanSort() && header.column.toggleSorting()"
                            >
                                <div class="flex items-center gap-1.5">
                                    <FlexRender
                                        :render="header.column.columnDef.header"
                                        :props="header.getContext()"
                                    />
                                    <template v-if="header.column.getCanSort()">
                                        <ArrowUp
                                            v-if="header.column.getIsSorted() === 'asc'"
                                            :size="14"
                                        />
                                        <ArrowDown
                                            v-else-if="header.column.getIsSorted() === 'desc'"
                                            :size="14"
                                        />
                                        <ArrowUpDown
                                            v-else
                                            :size="14"
                                            class="text-zinc-600"
                                        />
                                    </template>
                                </div>
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        <TableRow
                            v-if="table.getRowModel().rows.length === 0 && !adding"
                            class="border-zinc-700 hover:bg-transparent"
                        >
                            <td
                                :colspan="columns.length"
                                class="px-4 py-8 text-center text-sm text-zinc-400"
                            >
                                Поля не найдены
                            </td>
                        </TableRow>
                        <FeatureFlagRow
                            v-for="row in table.getRowModel().rows"
                            :key="row.id"
                            :draft="drafts[row.original.key]"
                            :saving="savingKey === row.original.key"
                            @save="saveFlag(row.original.key)"
                            @remove="removeFlag(row.original.key)"
                        />
                        <FeatureFlagRow
                            v-if="adding"
                            :draft="newFlag"
                            mode="create"
                            :saving="savingNew"
                            @save="saveNew"
                            @cancel="cancelAdd"
                        />
                    </TableBody>
                </Table>
            </div>

            <div
                v-if="!adding"
                class="mt-4"
            >
                <button
                    type="button"
                    @click="openAdd"
                    class="inline-flex items-center gap-2 rounded-lg border border-dashed border-zinc-700 px-4 py-2 text-sm text-zinc-300 transition-colors hover:border-amber-500 hover:text-white"
                >
                    <Plus :size="16" />
                    Добавить поле
                </button>
            </div>
        </template>
    </div>
</template>
