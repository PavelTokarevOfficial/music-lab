<script setup lang="ts">
import { formatTrackArtists } from '@/entities/track'
import { ref } from 'vue'
import { ListMusic, Music2, Trash2, X } from '@lucide/vue'
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import { usePlayerStore } from '../model/player-store'

const player = usePlayerStore()
const open = ref(false)

function clearQueue() {
    open.value = false
    player.clearQueue()
}
</script>

<template>
    <Dialog v-model:open="open">
        <button
            type="button"
            @click="open = true"
            aria-label="Очередь воспроизведения"
            title="Очередь"
            class="inline-flex items-center justify-center rounded-full p-2 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
        >
            <ListMusic :size="20" />
        </button>

        <DialogContent
            :show-close-button="false"
            overlay-class="bg-black/50! backdrop-blur-xs"
            class="max-h-[80vh] gap-4 rounded-2xl border-white/10 bg-zinc-900/50 text-zinc-100 sm:max-w-md"
        >
            <DialogClose
                class="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-zinc-300 transition-colors hover:bg-white/20 hover:text-zinc-100"
                aria-label="Закрыть"
            >
                <X :size="16" />
            </DialogClose>
            <DialogHeader class="pr-10">
                <DialogTitle>Очередь: <span class='text-zinc-400'>{{ player.queue.length }}</span></DialogTitle>
            </DialogHeader>

            <p
                v-if="!player.queue.length"
                class="py-4 text-sm text-zinc-400"
            >
                Очередь пуста
            </p>
            <div
                v-else
                class="max-h-80 space-y-1 overflow-y-auto pr-1"
            >
                <div
                    v-for="(track, index) in player.queue"
                    :key="track.deezerId"
                    class="flex items-center gap-2 rounded-lg p-1.5 transition-colors hover:bg-zinc-800"
                >
                    <button
                        type="button"
                        @click="player.playAt(index)"
                        class="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                        <img
                            v-if="track.albumCoverMedium || track.albumCover"
                            :src="track.albumCoverMedium || track.albumCover || ''"
                            :alt="track.title"
                            class="h-10 w-10 shrink-0 rounded-md object-cover"
                        />
                        <div
                            v-else
                            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-zinc-800 text-zinc-500"
                        >
                            <Music2 :size="16" />
                        </div>
                        <div class="min-w-0">
                            <div
                                class="truncate text-sm font-medium"
                                :class="
                                    track.deezerId === player.currentTrack?.deezerId
                                        ? 'text-amber-400'
                                        : 'text-zinc-100'
                                "
                            >
                                {{ track.title }}
                            </div>
                            <div class="truncate text-xs text-zinc-400">
                                {{ formatTrackArtists(track) || 'Неизвестный исполнитель' }}
                            </div>
                        </div>
                    </button>
                    <button
                        type="button"
                        @click="player.removeFromQueue(track.deezerId)"
                        :aria-label="`Удалить ${track.title} из очереди`"
                        class="inline-flex shrink-0 items-center justify-center rounded-full p-1.5 text-zinc-500 transition-colors hover:bg-zinc-700 hover:text-zinc-100"
                    >
                        <X :size="16" />
                    </button>
                </div>
            </div>

            <button
                type="button"
                @click="clearQueue"
                :disabled="!player.queue.length"
                class="flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-800 px-3 py-2 text-sm text-zinc-300 transition-colors hover:bg-zinc-700 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
                <Trash2 :size="16" />
                Очистить очередь
            </button>
        </DialogContent>
    </Dialog>
</template>
