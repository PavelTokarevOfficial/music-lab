<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { CircleCheck, CirclePause, CircleX, LoaderCircle, Plus } from '@lucide/vue'
import { io, type Socket } from 'socket.io-client'
import { useToastManager } from 'reka-ui'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Badge } from '@/shared/ui/badge'
import { Marker, MarkerContent, MarkerIcon } from '@/shared/ui/marker'
import { Progress } from '@/shared/ui/progress'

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
        processingTimeMs: number | null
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
const files = ref<AudioFile[]>([])
const selectedFile = ref<File | null>(null)
const uploadDialogOpen = ref(false)
const uploading = ref(false)
const deletingIds = ref<string[]>([])
const analyzingIds = ref<string[]>([])
const cancellingIds = ref<string[]>([])
const toast = useToastManager()
let socket: Socket | undefined

function notifyError(description: string) {
    toast.add({ title: 'Something went wrong', description, status: 'error' })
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
        notifyError('Select an MP3 file')
        return
    }
    uploading.value = true
    const form = new FormData()
    form.set('file', selectedFile.value)
    try {
        const response = await fetch(`${apiUrl}/analysis/files`, {
            method: 'POST',
            body: form,
        })
        if (!response.ok) {
            notifyError(await response.text())
        } else {
            selectedFile.value = null
            uploadDialogOpen.value = false
            toast.add({ title: 'Audio uploaded', description: 'The file was added to your music library.', status: 'success' })
        }
    } catch (reason) {
        notifyError(reason instanceof Error ? reason.message : 'Could not upload the audio file')
    } finally {
        uploading.value = false
    }
}

async function analyze(file: AudioFile) {
    analyzingIds.value = [...analyzingIds.value, file.id]
    try {
        const response = await fetch(`${apiUrl}/analysis/files/${file.id}/analyze`, { method: 'POST' })
        if (!response.ok) {
            notifyError(await response.text())
            analyzingIds.value = analyzingIds.value.filter((id) => id !== file.id)
        }
    } catch (reason) {
        notifyError(reason instanceof Error ? reason.message : 'Could not start analysis')
        analyzingIds.value = analyzingIds.value.filter((id) => id !== file.id)
    }
}

async function removeFile(file: AudioFile) {
    deletingIds.value = [...deletingIds.value, file.id]
    try {
        const response = await fetch(`${apiUrl}/analysis/files/${file.id}`, {
            method: 'DELETE',
        })
        if (!response.ok) notifyError(await response.text())
    } catch (reason) {
        notifyError(reason instanceof Error ? reason.message : 'Could not delete the audio file')
    } finally {
        deletingIds.value = deletingIds.value.filter((id) => id !== file.id)
    }
}

async function cancelJob(jobId: string) {
    cancellingIds.value = [...cancellingIds.value, jobId]
    try {
        const response = await fetch(`${apiUrl}/analysis/${jobId}/cancel`, {
            method: 'POST',
        })
        if (!response.ok) notifyError(await response.text())
    } catch (reason) {
        notifyError(reason instanceof Error ? reason.message : 'Could not stop analysis')
    } finally {
        cancellingIds.value = cancellingIds.value.filter((id) => id !== jobId)
    }
}

function latestJob(file: AudioFile) {
    return file.audioJobs?.[0] ?? null
}

function formatSize(bytes: number) {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function formatProcessingTime(milliseconds: number) {
    if (milliseconds < 1000) return `${milliseconds} ms`
    return `${(milliseconds / 1000).toFixed(2)} s`
}

onMounted(() => {
    loadFiles().catch((reason) => {
        notifyError(reason instanceof Error ? reason.message : 'Failed to load uploaded tracks')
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
        <div class="mb-6 flex items-center justify-between">
            <h1 class="text-3xl font-bold">Music library</h1>
            <Dialog v-model:open="uploadDialogOpen">
                <DialogTrigger as-child>
                    <Button size="icon" aria-label="Add audio file">
                        <Plus />
                    </Button>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Add audio</DialogTitle>
                        <DialogDescription>Select an MP3 file to add to your music library.</DialogDescription>
                    </DialogHeader>
                    <label class="grid gap-2 text-sm font-medium">
                        <span>MP3 file</span>
                        <Input type="file" accept="audio/mpeg,.mp3" :disabled="uploading" @change="selectFile" />
                    </label>
                    <p v-if="selectedFile" class="text-sm text-muted-foreground">
                        {{ selectedFile.name }} · {{ formatSize(selectedFile.size) }}
                    </p>
                    <div class="flex justify-end gap-2">
                        <Button variant="outline" :disabled="uploading" @click="uploadDialogOpen = false">
                            Cancel
                        </Button>
                        <Button :disabled="uploading || !selectedFile" @click="uploadFile">
                            {{ uploading ? 'Uploading...' : 'Upload' }}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>

        <section class="mt-6 grid gap-4">
            <article v-for="file in files" :key="file.id" class="rounded-xl border border-white/10 bg-white/5 p-5">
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
                    <button class="rounded-lg border border-red-400/40 px-3 py-2 text-red-200 disabled:opacity-50"
                        :disabled="deletingIds.includes(file.id)" @click="removeFile(file)">
                        {{ deletingIds.includes(file.id) ? 'Deleting...' : 'Delete' }}
                    </button>
                </div>

                <template v-for="job in file.audioJobs" :key="job.id">
                    <div class="mt-4">
                        <div class="mb-2 flex flex-col gap-1 text-sm sm:flex-row sm:items-center sm:justify-between">
                            <Marker class="w-auto min-w-0 flex-1">
                                <MarkerIcon
                                    :class="job.status === 'PROCESSING' ? 'animate-spin text-indigo-400' : job.status === 'COMPLETED' ? 'text-emerald-400' : job.status === 'FAILED' ? 'text-red-400' : 'text-white/60'">
                                    <LoaderCircle v-if="job.status === 'PROCESSING'" />
                                    <CircleCheck v-else-if="job.status === 'COMPLETED'" />
                                    <CircleX v-else-if="job.status === 'FAILED'" />
                                    <CirclePause v-else-if="job.status === 'CANCELLED'" />
                                    <span v-else class="size-2 rounded-full bg-amber-400" />
                                </MarkerIcon>
                                <MarkerContent class="truncate">
                                    {{ job.result?.modelName ?? 'MTG-Jamendo Genre' }} · {{ job.status === 'PROCESSING'
                                        ? 'Working' : job.status }}
                                </MarkerContent>
                            </Marker>
                            <span class="shrink-0 whitespace-nowrap">
                                {{ job.progress ?? 0 }}% · {{ job.stage }}
                            </span>
                        </div>
                        <Progress v-if="job.status !== 'FAILED'" :model-value="job.progress ?? 0"
                            :aria-label="`Analysis progress: ${job.progress ?? 0}%`" />
                    </div>
                    <p v-if="job.errorMessage" class="mt-2 text-sm text-red-300">
                        {{ job.errorMessage }}
                    </p>

                    <button v-if="job.status === 'PENDING' || job.status === 'PROCESSING'"
                        class="mt-3 rounded-lg border border-red-400/40 px-4 py-2 text-red-200 disabled:opacity-50"
                        :disabled="cancellingIds.includes(job.id)" @click="cancelJob(job.id)">
                        {{ cancellingIds.includes(job.id) ? 'Stopping...' : 'Stop analysis' }}
                    </button>

                    <div v-if="job.result" class="mt-4">
                        <p class="text-sm text-white/70">
                            {{ job.result.modelName }} {{ job.result.modelVersion }}
                            <span v-if="job.result.processingTimeMs != null">
                                · Analysis time {{ formatProcessingTime(job.result.processingTimeMs) }}
                            </span>
                        </p>
                        <div class="mt-3 flex flex-wrap gap-2">
                            <Badge v-for="(item, i) in job.result.genres" :key="item.genre"
                                :class="i < 3 ? 'bg-blue-500 text-white dark:bg-blue-600' : '!bg-gray-800 text-white'">
                                <span>{{ item.genre }}</span>
                                <strong>{{ (item.probability * 100).toFixed(2) }}%</strong>
                            </Badge>
                        </div>
                    </div>
                </template>

                <button
                    v-if="!latestJob(file) || latestJob(file)?.status === 'FAILED' || latestJob(file)?.status === 'COMPLETED'"
                    class="mt-4 rounded-lg bg-indigo-500 px-4 py-2 font-semibold disabled:opacity-50"
                    :disabled="analyzingIds.includes(file.id)" @click="analyze(file)">
                    {{ analyzingIds.includes(file.id) ? 'Starting...' : 'Analyze' }}
                </button>
            </article>

            <p v-if="files.length === 0"
                class="rounded-xl border border-dashed border-white/20 p-8 text-center text-white/60">
                No uploaded tracks yet
            </p>
        </section>
    </main>
</template>
