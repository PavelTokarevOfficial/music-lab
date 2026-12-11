<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { io, type Socket } from 'socket.io-client'

interface ModelInfo {
    id: string
    name: string
    status: 'NOT_INSTALLED' | 'DOWNLOADING' | 'INSTALLED' | 'ERROR' | 'CANCELLED'
}

interface GenreProbability {
    genre: string
    probability: number
}

interface AnalysisJob {
    id: string
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED'
    progress: number
    stage: string
    errorMessage?: string | null
    result?: {
        genres: GenreProbability[]
        duration: number
        modelName: string
        modelVersion: string
    } | null
}

interface AudioFile {
    id: string
    originalName: string
    mimeType: string
    sizeBytes: number
    s3Key: string
    metadata?: { duration?: number } | null
    createdAt: string
    audioJobs: AnalysisJob[]
}

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'
const models = ref<ModelInfo[]>([])
const catalogId = ref('')
const files = ref<AudioFile[]>([])
const selectedFile = ref<File | null>(null)
const error = ref('')
const uploading = ref(false)
const deletingIds = ref<string[]>([])
const analyzingIds = ref<string[]>([])
const cancellingIds = ref<string[]>([])
let socket: Socket | undefined

async function loadModels() {
    const response = await fetch(`${apiUrl}/models`)
    if (!response.ok) throw new Error('Failed to load models')
    models.value = await response.json()
    const installed = models.value.find((model) => model.status === 'INSTALLED')
    if (installed && !catalogId.value) catalogId.value = installed.id
}

async function loadFiles() {
    const response = await fetch(`${apiUrl}/analysis/files`)
    if (!response.ok) throw new Error('Failed to load uploaded tracks')
    files.value = await response.json()
}

function selectFile(event: Event) {
    const input = event.target as HTMLInputElement
    selectedFile.value = input.files?.[0] ?? null
}

async function uploadFile() {
    if (!selectedFile.value) {
        error.value = 'Select an MP3 file'
        return
    }
    uploading.value = true
    error.value = ''
    const form = new FormData()
    form.set('file', selectedFile.value)
    const response = await fetch(`${apiUrl}/analysis/files`, {
        method: 'POST',
        body: form,
    })
    if (!response.ok) {
        error.value = await response.text()
    } else {
        selectedFile.value = null
    }
    uploading.value = false
}

async function analyze(file: AudioFile) {
    if (!catalogId.value) {
        error.value = 'Select an installed model'
        return
    }
    analyzingIds.value = [...analyzingIds.value, file.id]
    error.value = ''
    const response = await fetch(`${apiUrl}/analysis/files/${file.id}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ catalogId: catalogId.value }),
    })
    if (!response.ok) {
        error.value = await response.text()
        analyzingIds.value = analyzingIds.value.filter((id) => id !== file.id)
        return
    }
}

async function removeFile(file: AudioFile) {
    deletingIds.value = [...deletingIds.value, file.id]
    const response = await fetch(`${apiUrl}/analysis/files/${file.id}`, {
        method: 'DELETE',
    })
    if (!response.ok) error.value = await response.text()
    deletingIds.value = deletingIds.value.filter((id) => id !== file.id)
}

async function cancelAnalysis(file: AudioFile) {
    const job = latestJob(file)
    if (!job) return
    cancellingIds.value = [...cancellingIds.value, job.id]
    const response = await fetch(`${apiUrl}/analysis/${job.id}/cancel`, {
        method: 'POST',
    })
    if (!response.ok) error.value = await response.text()
    cancellingIds.value = cancellingIds.value.filter((id) => id !== job.id)
}

function latestJob(file: AudioFile) {
    return file.audioJobs?.[0] ?? null
}

function formatSize(bytes: number) {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

onMounted(() => {
    Promise.all([loadModels(), loadFiles()]).catch((reason) => {
        error.value = reason instanceof Error ? reason.message : 'Failed to load'
    })
    const websocketUrl =
        import.meta.env.VITE_WS_URL ||
        (import.meta.env.VITE_API_URL?.startsWith('http')
            ? import.meta.env.VITE_API_URL
            : window.location.origin)
    socket = io(`${websocketUrl}/updates`, {
        transports: ['websocket'],
    })
    socket.on('library-updated', (updatedFiles: AudioFile[]) => {
        files.value = updatedFiles
        analyzingIds.value = []
    })
    socket.emit('subscribe-library')
})

onUnmounted(() => {
    socket?.disconnect()
})
</script>

<template>
    <main class="mx-auto max-w-5xl p-6 text-white">
        <h1 class="mb-6 text-3xl font-bold">Music library</h1>

        <section class="grid gap-4 rounded-xl border border-white/10 bg-white/5 p-5 md:grid-cols-[1fr_2fr_auto]">
            <label class="flex flex-col gap-2">
                <span>Model</span>
                <select v-model="catalogId" class="rounded-lg border border-white/20 bg-gray-900 p-3">
                    <option value="" disabled>Select a model</option>
                    <option
                        v-for="model in models.filter((item) => item.status === 'INSTALLED')"
                        :key="model.id"
                        :value="model.id"
                    >
                        {{ model.name }}
                    </option>
                </select>
            </label>

            <label class="flex flex-col gap-2">
                <span>Add MP3</span>
                <input
                    type="file"
                    accept="audio/mpeg,.mp3"
                    class="rounded-lg border border-white/20 p-2"
                    @change="selectFile"
                />
            </label>

            <button
                class="self-end rounded-lg bg-emerald-600 px-4 py-3 font-semibold disabled:opacity-50"
                :disabled="uploading"
                @click="uploadFile"
            >
                {{ uploading ? 'Uploading...' : 'Upload' }}
            </button>
        </section>

        <p v-if="error" class="mt-4 rounded-lg bg-red-950 p-3 text-red-200">{{ error }}</p>

        <section class="mt-6 grid gap-4">
            <article
                v-for="file in files"
                :key="file.id"
                class="rounded-xl border border-white/10 bg-white/5 p-5"
            >
                <div class="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h2 class="text-xl font-semibold">{{ file.originalName }}</h2>
                        <p class="mt-1 text-sm text-white/60">
                            {{ formatSize(file.sizeBytes) }}
                            <span v-if="file.metadata?.duration">
                                · {{ Math.round(file.metadata.duration) }} seconds
                            </span>
                        </p>
                    </div>
                    <button
                        class="rounded-lg border border-red-400/40 px-3 py-2 text-red-200 disabled:opacity-50"
                        :disabled="deletingIds.includes(file.id)"
                        @click="removeFile(file)"
                    >
                        {{ deletingIds.includes(file.id) ? 'Deleting...' : 'Delete' }}
                    </button>
                </div>

                <template v-if="latestJob(file)">
                    <div class="mt-4">
                        <div class="mb-2 flex justify-between text-sm">
                            <span>Status: <strong>{{ latestJob(file)?.status }}</strong></span>
                            <span>{{ latestJob(file)?.progress ?? 0 }}% · {{ latestJob(file)?.stage }}</span>
                        </div>
                        <div
                            v-if="latestJob(file)?.status !== 'FAILED'"
                            class="h-2 overflow-hidden rounded bg-black/30"
                        >
                            <div
                                class="h-full bg-indigo-500 transition-[width]"
                                :style="{ width: `${latestJob(file)?.progress ?? 0}%` }"
                            />
                        </div>
                    </div>
                    <p v-if="latestJob(file)?.errorMessage" class="mt-2 text-sm text-red-300">
                        {{ latestJob(file)?.errorMessage }}
                    </p>

                    <button
                        v-if="latestJob(file)?.status === 'PENDING' || latestJob(file)?.status === 'PROCESSING'"
                        class="mt-3 rounded-lg border border-red-400/40 px-4 py-2 text-red-200 disabled:opacity-50"
                        :disabled="cancellingIds.includes(latestJob(file)?.id ?? '')"
                        @click="cancelAnalysis(file)"
                    >
                        {{ cancellingIds.includes(latestJob(file)?.id ?? '') ? 'Stopping...' : 'Stop analysis' }}
                    </button>

                    <div v-if="latestJob(file)?.result" class="mt-4">
                        <p class="text-sm text-white/70">
                            {{ latestJob(file)?.result?.modelName }}
                            {{ latestJob(file)?.result?.modelVersion }}
                        </p>
                        <div class="mt-3 grid gap-2">
                            <div
                                v-for="item in latestJob(file)?.result?.genres ?? []"
                                :key="item.genre"
                                class="flex justify-between rounded-lg bg-black/20 px-3 py-2"
                            >
                                <span>{{ item.genre }}</span>
                                <strong>{{ (item.probability * 100).toFixed(2) }}%</strong>
                            </div>
                        </div>
                    </div>
                </template>

                <button
                    v-if="!latestJob(file) || latestJob(file)?.status === 'FAILED' || latestJob(file)?.status === 'COMPLETED'"
                    class="mt-4 rounded-lg bg-indigo-500 px-4 py-2 font-semibold disabled:opacity-50"
                    :disabled="analyzingIds.includes(file.id) || !catalogId"
                    @click="analyze(file)"
                >
                    {{ analyzingIds.includes(file.id) ? 'Starting...' : 'Analyze' }}
                </button>
            </article>

            <p v-if="files.length === 0" class="rounded-xl border border-dashed border-white/20 p-8 text-center text-white/60">
                No uploaded tracks yet
            </p>
        </section>
    </main>
</template>
