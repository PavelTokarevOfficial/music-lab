<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { io, type Socket } from 'socket.io-client'

interface ModelInfo {
    id: string
    name: string
    description: string
    task: string
    repository: string
    version: string
    format: string
    runtime: string
    estimatedSizeBytes: number
    status: 'NOT_INSTALLED' | 'DOWNLOADING' | 'INSTALLED' | 'ERROR' | 'CANCELLED'
    downloadedBytes: number
    sizeBytes: number | null
    errorMessage: string | null
    files: Array<{ relativePath: string; purpose: string }>
}

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'
const models = ref<ModelInfo[]>([])
const error = ref('')
const loading = ref(true)
let socket: Socket | undefined
let websocketSnapshotReceived = false

async function loadModels() {
    loading.value = true
    const response = await fetch(`${apiUrl}/models`)
    if (!response.ok) throw new Error('Failed to load model catalog')
    if (!websocketSnapshotReceived) {
        models.value = await response.json()
    }
    loading.value = false
}

async function download(model: ModelInfo) {
    error.value = ''
    const response = await fetch(`${apiUrl}/models/${model.id}/download`, {
        method: 'POST',
    })
    if (!response.ok) {
        error.value = await response.text()
        return
    }
}

async function cancel(model: ModelInfo) {
    await fetch(`${apiUrl}/models/${model.id}/download/cancel`, { method: 'POST' })
}

async function remove(model: ModelInfo) {
    await fetch(`${apiUrl}/models/${model.id}`, { method: 'DELETE' })
}

function formatBytes(bytes: number) {
    if (!bytes) return '0 MB'
    return `${(bytes / 1024 / 1024).toFixed(0)} MB`
}

onMounted(() => {
    loadModels().catch((reason) => {
        error.value = reason instanceof Error ? reason.message : 'Failed to load'
        loading.value = false
    })
    const websocketUrl =
        import.meta.env.VITE_WS_URL ||
        (import.meta.env.VITE_API_URL?.startsWith('http')
            ? import.meta.env.VITE_API_URL
            : window.location.origin)
    socket = io(`${websocketUrl}/updates`, { transports: ['websocket'] })
    socket.on('models-updated', (updatedModels: ModelInfo[]) => {
        websocketSnapshotReceived = true
        models.value = updatedModels
        loading.value = false
    })
    socket.on('connect', () => socket?.emit('subscribe-library'))
    socket.on('disconnect', () => {
        if (models.value.length === 0) {
            loadModels().catch((reason) => {
                error.value = reason instanceof Error ? reason.message : 'Failed to load'
                loading.value = false
            })
        }
    })
    socket.emit('subscribe-library')
})

onUnmounted(() => socket?.disconnect())
</script>

<template>
    <main class="mx-auto max-w-5xl p-6 text-white">
        <h1 class="mb-6 text-3xl font-bold">Model management</h1>
        <p v-if="error" class="mb-4 rounded-lg bg-red-950 p-3 text-red-200">{{ error }}</p>
        <p v-if="loading" class="mb-4 text-white/60">Loading models...</p>

        <section class="grid gap-4">
            <article
                v-for="model in models"
                :key="model.id"
                class="rounded-xl border border-white/10 bg-white/5 p-5"
            >
                <div class="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h2 class="text-xl font-semibold">{{ model.name }}</h2>
                        <p class="mt-1 text-white/70">{{ model.description }}</p>
                    </div>
                    <span class="rounded-full bg-black/30 px-3 py-1 text-sm">{{ model.status }}</span>
                </div>

                <dl class="mt-4 grid gap-2 text-sm md:grid-cols-2">
                    <div><dt class="text-white/50">Task</dt><dd>{{ model.task }}</dd></div>
                    <div><dt class="text-white/50">Repository</dt><dd>{{ model.repository }}</dd></div>
                    <div><dt class="text-white/50">Format / runtime</dt><dd>{{ model.format }} / {{ model.runtime }}</dd></div>
                    <div><dt class="text-white/50">Size</dt><dd>{{ formatBytes(model.sizeBytes ?? model.estimatedSizeBytes) }}</dd></div>
                </dl>

                <details class="mt-4 text-sm">
                    <summary class="cursor-pointer text-white/70">Required files</summary>
                    <ul class="mt-2 list-disc pl-5">
                        <li v-for="file in model.files" :key="file.relativePath">
                            {{ file.relativePath }} — {{ file.purpose }}
                        </li>
                    </ul>
                </details>

                <div v-if="model.status === 'DOWNLOADING'" class="mt-4">
                    <div class="mb-2 text-sm">
                        Downloaded {{ formatBytes(model.downloadedBytes) }}
                    </div>
                    <div class="h-2 overflow-hidden rounded bg-black/30">
                        <div
                            class="h-full bg-indigo-500"
                            :style="{ width: `${Math.min(100, model.downloadedBytes / model.estimatedSizeBytes * 100)}%` }"
                        />
                    </div>
                </div>

                <p v-if="model.errorMessage" class="mt-3 text-sm text-red-300">{{ model.errorMessage }}</p>

                <div class="mt-4 flex gap-3">
                    <button
                        v-if="model.status !== 'INSTALLED' && model.status !== 'DOWNLOADING'"
                        class="rounded-lg bg-indigo-500 px-4 py-2"
                        @click="download(model)"
                    >
                        Download
                    </button>
                    <button
                        v-if="model.status === 'DOWNLOADING'"
                        class="rounded-lg bg-red-700 px-4 py-2"
                        @click="cancel(model)"
                    >
                        Cancel
                    </button>
                    <button
                        v-if="model.status === 'INSTALLED'"
                        class="rounded-lg bg-red-700 px-4 py-2"
                        @click="remove(model)"
                    >
                        Delete
                    </button>
                </div>
            </article>
        </section>
    </main>
</template>
