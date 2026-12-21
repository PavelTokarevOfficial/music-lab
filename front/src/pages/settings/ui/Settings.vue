<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    LoaderCircle,
    Plus,
    Search,
} from '@lucide/vue'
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
import {
    Table,
    TableBody,
    TableHead,
    TableHeader,
    TableRow,
} from '@/shared/ui/table'
import {
    createFeatureFlag,
    deleteFeatureFlag,
    fetchFeatureFlags,
    updateFeatureFlag,
    type FeatureFlag,
} from '@/shared/lib/feature-flags'

const flags = ref<FeatureFlag[]>([])
const drafts = reactive<Record<string, FeatureFlag>>({})
const loading = ref(true)
const error = ref('')
const notice = ref('')
const savingKey = ref<string | null>(null)
const adding = ref(false)
const savingNew = ref(false)
const search = ref('')
const sorting = ref<SortingState>([])

function emptyFlag(): FeatureFlag {
    return { key: '', name: '', description: '', type: 'string', value: '' }
}

const newFlag = reactive<FeatureFlag>(emptyFlag())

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
        sorting.value =
            typeof updater === 'function' ? updater(sorting.value) : updater
    },
    onGlobalFilterChange: (updater: Updater<string>) => {
        search.value =
            typeof updater === 'function' ? updater(search.value) : updater
    },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
})

function messageFrom(reason: unknown, fallback: string): string {
    return reason instanceof Error ? reason.message : fallback
}

function setDrafts(list: FeatureFlag[]) {
    for (const key of Object.keys(drafts)) delete drafts[key]
    for (const flag of list) drafts[flag.key] = { ...flag }
}

function clearMessages() {
    error.value = ''
    notice.value = ''
}

function validate(draft: FeatureFlag): string | null {
    const key = draft.key.trim()
    if (!key) return 'Укажите ключ поля'
    if (/\s/.test(key)) return 'Ключ поля не должен содержать пробелы'
    if (!draft.name.trim()) return 'Укажите название поля'
    if (
        draft.type === 'number' &&
        (draft.value.trim() === '' ||
            !Number.isFinite(Number(draft.value.trim())))
    ) {
        return 'Значение должно быть числом'
    }
    if (
        draft.type === 'boolean' &&
        draft.value !== 'true' &&
        draft.value !== 'false'
    ) {
        return 'Значение чекбокса должно быть true или false'
    }
    return null
}

async function load() {
    loading.value = true
    clearMessages()
    try {
        const result = await fetchFeatureFlags()
        flags.value = result
        setDrafts(result)
    } catch (reason) {
        error.value = messageFrom(
            reason,
            'Не удалось загрузить настройки',
        )
    } finally {
        loading.value = false
    }
}

async function saveFlag(originalKey: string) {
    const draft = drafts[originalKey]
    if (!draft) return
    const problem = validate(draft)
    if (problem) {
        error.value = problem
        notice.value = ''
        return
    }

    savingKey.value = originalKey
    clearMessages()
    try {
        const updated = await updateFeatureFlag(originalKey, {
            key: draft.key.trim(),
            name: draft.name.trim(),
            description: draft.description.trim(),
            type: draft.type,
            value: draft.value,
        })
        flags.value = flags.value.map((flag) =>
            flag.key === originalKey ? updated : flag,
        )
        if (originalKey !== updated.key) delete drafts[originalKey]
        drafts[updated.key] = { ...updated }
        notice.value = 'Изменения сохранены'
    } catch (reason) {
        error.value = messageFrom(
            reason,
            'Не удалось сохранить поле',
        )
    } finally {
        savingKey.value = null
    }
}

async function removeFlag(key: string) {
    const label = drafts[key]?.name.trim() || key
    if (!window.confirm(`Удалить поле «${label}»?`)) return

    savingKey.value = key
    clearMessages()
    try {
        await deleteFeatureFlag(key)
        flags.value = flags.value.filter((flag) => flag.key !== key)
        delete drafts[key]
        notice.value = 'Поле удалено'
    } catch (reason) {
        error.value = messageFrom(reason, 'Не удалось удалить поле')
    } finally {
        savingKey.value = null
    }
}

function openAdd() {
    clearMessages()
    Object.assign(newFlag, emptyFlag())
    adding.value = true
}

function cancelAdd() {
    adding.value = false
    Object.assign(newFlag, emptyFlag())
    clearMessages()
}

async function saveNew() {
    const problem = validate(newFlag)
    if (problem) {
        error.value = problem
        notice.value = ''
        return
    }

    savingNew.value = true
    clearMessages()
    try {
        const created = await createFeatureFlag({
            key: newFlag.key.trim(),
            name: newFlag.name.trim(),
            description: newFlag.description.trim(),
            type: newFlag.type,
            value: newFlag.value,
        })
        flags.value = [...flags.value, created]
        drafts[created.key] = { ...created }
        adding.value = false
        Object.assign(newFlag, emptyFlag())
        notice.value = 'Поле добавлено'
    } catch (reason) {
        error.value = messageFrom(reason, 'Не удалось добавить поле')
    } finally {
        savingNew.value = false
    }
}

onMounted(load)
</script>

<template>
    <main class="min-h-screen bg-slate-950 px-4 py-8 text-slate-100">
        <div class="mx-auto max-w-6xl">
            <h1 class="text-3xl font-bold">Настройки приложения</h1>
            <p class="mt-2 text-sm text-slate-400">
                Глобальные параметры хранятся в базе данных и применяются к новым
                трекам.
            </p>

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
            <p v-if="loading" class="mt-6 flex items-center gap-2 text-slate-400">
                <LoaderCircle :size="16" class="animate-spin" />
                Загрузка…
            </p>

            <template v-else>
                <div class="mt-6 flex flex-wrap items-center justify-between gap-3">
                    <h2 class="text-lg font-semibold">Фича-флаги</h2>
                    <div class="relative w-full max-w-sm">
                        <Search
                            :size="16"
                            class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                        />
                        <Input
                            :model-value="search"
                            @update:model-value="
                                (value) => (search = String(value))
                            "
                            placeholder="Поиск по полям"
                            class="border-slate-700 bg-slate-950 pl-9 text-slate-100 placeholder:text-slate-500"
                        />
                    </div>
                </div>

                <div
                    class="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-900"
                >
                    <Table class="min-w-[1080px] text-slate-100">
                        <TableHeader>
                            <TableRow
                                v-for="headerGroup in table.getHeaderGroups()"
                                :key="headerGroup.id"
                                class="border-slate-800 hover:bg-transparent"
                            >
                                <TableHead
                                    v-for="header in headerGroup.headers"
                                    :key="header.id"
                                    class="px-3 text-slate-400"
                                    :class="
                                        header.column.getCanSort()
                                            ? 'cursor-pointer select-none hover:text-slate-200'
                                            : ''
                                    "
                                    @click="
                                        header.column.getCanSort() &&
                                        header.column.toggleSorting()
                                    "
                                >
                                    <div class="flex items-center gap-1.5">
                                        <FlexRender
                                            :render="header.column.columnDef.header"
                                            :props="header.getContext()"
                                        />
                                        <template v-if="header.column.getCanSort()">
                                            <ArrowUp
                                                v-if="
                                                    header.column.getIsSorted() ===
                                                    'asc'
                                                "
                                                :size="14"
                                            />
                                            <ArrowDown
                                                v-else-if="
                                                    header.column.getIsSorted() ===
                                                    'desc'
                                                "
                                                :size="14"
                                            />
                                            <ArrowUpDown
                                                v-else
                                                :size="14"
                                                class="text-slate-600"
                                            />
                                        </template>
                                    </div>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            <TableRow
                                v-if="
                                    table.getRowModel().rows.length === 0 &&
                                    !adding
                                "
                                class="border-slate-800 hover:bg-transparent"
                            >
                                <td
                                    :colspan="columns.length"
                                    class="px-4 py-8 text-center text-sm text-slate-400"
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

                <div v-if="!adding" class="mt-4">
                    <button
                        type="button"
                        @click="openAdd"
                        class="inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-700 px-4 py-2 text-sm text-slate-300 transition-colors hover:border-violet-500 hover:text-white"
                    >
                        <Plus :size="16" />
                        Добавить поле
                    </button>
                </div>
            </template>
        </div>
    </main>
</template>
