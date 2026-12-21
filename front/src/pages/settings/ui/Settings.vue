<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Check, LoaderCircle, Save } from '@lucide/vue'
import {
    fetchFeatureFlags,
    updateFeatureFlag,
    type FeatureFlag,
} from '@/shared/lib/feature-flags'

const flags = ref<FeatureFlag[]>([])
const drafts = ref<Record<string, string>>({})
const loading = ref(true)
const error = ref('')
const saving = ref<string | null>(null)
const savedKey = ref<string | null>(null)

async function load() {
    loading.value = true
    error.value = ''
    try {
        const result = await fetchFeatureFlags()
        flags.value = result
        drafts.value = Object.fromEntries(result.map((flag) => [flag.key, flag.value]))
    } catch (reason) {
        error.value = reason instanceof Error ? reason.message : 'Не удалось загрузить настройки'
    } finally {
        loading.value = false
    }
}

async function save(flag: FeatureFlag) {
    const value = drafts.value[flag.key] ?? flag.value
    saving.value = flag.key
    error.value = ''
    savedKey.value = null
    try {
        const updated = await updateFeatureFlag(flag.key, value)
        const index = flags.value.findIndex((item) => item.key === flag.key)
        if (index >= 0) flags.value[index] = updated
        drafts.value[flag.key] = updated.value
        savedKey.value = flag.key
    } catch (reason) {
        error.value = reason instanceof Error ? reason.message : 'Не удалось сохранить настройку'
    } finally {
        saving.value = null
    }
}

function edit(flag: FeatureFlag, value: string) {
    drafts.value[flag.key] = value
    if (savedKey.value === flag.key) savedKey.value = null
}

onMounted(load)
</script>

<template>
    <main class="min-h-screen bg-slate-950 px-4 py-8 text-slate-100">
        <div class="mx-auto max-w-3xl">
            <h1 class="text-3xl font-bold">Настройки приложения</h1>
            <p class="mt-2 text-sm text-slate-400">
                Глобальные параметры хранятся в базе данных и применяются к новым
                трекам.
            </p>

            <p v-if="error" class="mt-6 rounded-xl bg-red-950 px-4 py-3 text-red-200">
                {{ error }}
            </p>
            <p v-if="loading" class="mt-6 flex items-center gap-2 text-slate-400">
                <LoaderCircle :size="16" class="animate-spin" />
                Загрузка…
            </p>

            <div v-else class="mt-6 grid gap-4">
                <article
                    v-for="flag in flags"
                    :key="flag.key"
                    class="rounded-xl bg-slate-900 p-4"
                >
                    <div class="flex flex-wrap items-start justify-between gap-3">
                        <div class="min-w-0 flex-1">
                            <h2 class="font-semibold">{{ flag.name }}</h2>
                            <p class="mt-1 text-sm text-slate-400">{{ flag.description }}</p>
                            <p class="mt-2 font-mono text-xs text-slate-500">{{ flag.key }}</p>
                        </div>
                    </div>
                    <div class="mt-4 flex flex-wrap items-center gap-2">
                        <label class="sr-only" :for="`flag-${flag.key}`">Значение</label>
                        <input
                            :id="`flag-${flag.key}`"
                            :value="drafts[flag.key] ?? flag.value"
                            @input="edit(flag, ($event.target as HTMLInputElement).value)"
                            @keyup.enter="save(flag)"
                            class="min-w-40 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-violet-500"
                            placeholder="true / false"
                        />
                        <button
                            @click="save(flag)"
                            :disabled="saving !== null"
                            class="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-3 py-2 text-sm transition-colors hover:bg-violet-600 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <LoaderCircle
                                v-if="saving === flag.key"
                                :size="16"
                                class="animate-spin"
                            />
                            <Save v-else :size="16" />
                            Сохранить
                        </button>
                        <span
                            v-if="savedKey === flag.key"
                            class="inline-flex items-center gap-1 text-sm text-emerald-400"
                        >
                            <Check :size="16" />
                            Сохранено
                        </span>
                    </div>
                </article>
            </div>
        </div>
    </main>
</template>
