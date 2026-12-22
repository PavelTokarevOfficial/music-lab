<script setup lang="ts">
import { LoaderCircle, Pause, Play, RotateCcw, Square } from '@lucide/vue'
import { Badge } from '@/shared/ui/badge'
import { Trace, TraceIcon, TraceLine, TraceTitle } from '@/shared/ui/trace'
import type { GenreProbability } from '@/shared/api'
import {
    actionKey,
    actionTitle,
    traceStatus,
    type StageAction,
    type TrackStage,
} from '../model/track-stages'

defineProps<{
    stages: TrackStage[]
    pendingAction: string | null
    actionError: string
    errorMessage: string
    genres: GenreProbability[]
}>()

const emit = defineEmits<{
    action: [action: StageAction]
}>()
</script>

<template>
    <div>
        <Trace class="gap-1">
            <div
                v-for="stage in stages"
                :key="stage.key"
                class="min-w-0"
            >
                <TraceLine
                    :status="traceStatus(stage.state)"
                    :class="[
                        'gap-2.5 text-base',
                        stage.state === 'active'
                            ? 'w-full text-amber-400 [&_[data-slot=trace-icon]]:text-amber-400'
                            : 'w-full',
                    ]"
                >
                    <TraceIcon class="size-5">
                        <LoaderCircle
                            v-if="stage.state === 'active'"
                            :size="20"
                            class="size-5 animate-spin"
                        />
                        <component
                            v-else
                            :is="stage.icon"
                            :size="20"
                            class="size-5"
                        />
                    </TraceIcon>
                    <TraceTitle>{{ stage.title }}</TraceTitle>
                    <button
                        v-for="action in stage.actions"
                        :key="actionKey(action)"
                        @click="emit('action', action)"
                        :disabled="pendingAction !== null"
                        :title="actionTitle(action, stage.state, pendingAction)"
                        :aria-label="actionTitle(action, stage.state, pendingAction)"
                        class="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-zinc-700 text-zinc-200 transition-colors hover:bg-zinc-600 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        <LoaderCircle
                            v-if="pendingAction === actionKey(action)"
                            :size="12"
                            class="animate-spin"
                        />
                        <Pause
                            v-else-if="action.type === 'analysis' && action.mode === 'stop'"
                            :size="11"
                            fill="currentColor"
                        />
                        <Square
                            v-else-if="action.type === 'analysis' && action.mode === 'reset'"
                            :size="10"
                            fill="currentColor"
                        />
                        <RotateCcw
                            v-else-if="action.type === 'retry' || stage.state === 'error'"
                            :size="11"
                        />
                        <Play
                            v-else
                            :size="11"
                            fill="currentColor"
                        />
                    </button>
                </TraceLine>
                <div
                    v-if="stage.state === 'active' && stage.progress != null"
                    class="ml-7 mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-700"
                >
                    <div
                        class="h-full rounded-full bg-amber-500 transition-all duration-500"
                        :style="{
                            width: `${Math.max(0, Math.min(100, stage.progress))}%`,
                        }"
                    />
                </div>
            </div>
        </Trace>

        <p
            v-if="errorMessage"
            class="mt-3 rounded-lg bg-red-950/60 px-2.5 py-2 text-xs text-red-300"
        >
            {{ errorMessage }}
        </p>
        <p
            v-if="actionError"
            class="mt-2 rounded-lg bg-red-950/60 px-2.5 py-2 text-xs text-red-300"
        >
            {{ actionError }}
        </p>
        <div
            v-if="genres.length"
            class="mt-3 flex flex-wrap gap-1.5"
        >
            <Badge
                v-for="(item, index) in genres"
                :key="item.genre"
                :class="index < 3 ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-700 text-zinc-200'"
            >
                {{ item.genre }} · {{ (item.probability * 100).toFixed(1) }}%
            </Badge>
        </div>
    </div>
</template>
