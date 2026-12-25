<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Maximize2, Minimize2 } from '@lucide/vue'
import { Button } from '@/shared/ui/button'
import { ScrollArea } from '@/shared/ui/scroll-area'
import type { LyricsLine } from '../model/lyrics'
import TrackLyricLine from './TrackLyricLine.vue'
import TrackLyricsSkeleton from './TrackLyricsSkeleton.vue'

const MAX_LINE_DISTANCE = 10
const VIRTUAL_WINDOW_RADIUS = 8

const props = withDefaults(
    defineProps<{
        url?: string | null
        lines: LyricsLine[]
        loading?: boolean
        error?: string
        activeIndex?: number
        playing?: boolean
        expanded?: boolean
    }>(),
    {
        loading: false,
        error: '',
        activeIndex: -1,
        playing: false,
        expanded: false,
    }
)

const emit = defineEmits<{
    toggleExpanded: []
}>()

const scrollArea = ref<{ getViewport: () => HTMLElement | null } | null>(null)

const resolvedActiveIndex = computed(() => {
    if (props.activeIndex >= 0) return props.activeIndex
    if (props.playing && props.lines.length) return 0
    return -1
})

const immersive = computed(() => props.playing && props.lines.length > 0)

function lineDistance(index: number): number {
    if (!immersive.value) return -1
    const center = resolvedActiveIndex.value >= 0 ? resolvedActiveIndex.value : 0
    return Math.min(MAX_LINE_DISTANCE, Math.abs(index - center))
}

const virtualRange = computed(() => {
    if (!immersive.value) return null
    const center = resolvedActiveIndex.value >= 0 ? resolvedActiveIndex.value : 0
    return {
        start: Math.max(0, center - VIRTUAL_WINDOW_RADIUS),
        end: Math.min(props.lines.length, center + VIRTUAL_WINDOW_RADIUS + 1),
    }
})

const renderedLines = computed(() => {
    const range = virtualRange.value
    if (!range) {
        return props.lines.map((line, index) => ({ line, index }))
    }
    return props.lines.slice(range.start, range.end).map((line, offset) => ({
        line,
        index: range.start + offset,
    }))
})

const hiddenLinesBefore = computed(() => virtualRange.value?.start ?? 0)
const hiddenLinesAfter = computed(() =>
    virtualRange.value ? props.lines.length - virtualRange.value.end : 0
)

const linesClass = computed(() => {
    if (props.expanded) {
        return [
            'lyrics-lines',
            immersive.value ? 'lyrics-lines--immersive-wide' : 'lyrics-lines--centered',
        ]
    }
    if (immersive.value) return ['lyrics-lines', 'lyrics-lines--immersive']
    return ['lyrics-lines']
})

async function centerActiveLine(index: number) {
    if (index < 0) return
    await nextTick()
    const root = scrollArea.value?.getViewport() ?? null
    if (!root) return
    const line = root.querySelector<HTMLElement>(`[data-lyrics-line="${index}"]`)
    if (!line) return
    const rootRect = root.getBoundingClientRect()
    const lineRect = line.getBoundingClientRect()
    const top =
        root.scrollTop + (lineRect.top - rootRect.top) - root.clientHeight / 2 + lineRect.height / 2
    root.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
}

watch([resolvedActiveIndex, () => props.playing, () => props.expanded], ([index, playing]) => {
    if (playing) void centerActiveLine(index)
})
</script>

<template>
    <div
        v-if="url"
        :class="[
            'lyrics-root relative isolate',
            expanded ? 'lyrics-root--expanded h-full' : 'p-5 sm:p-6',
        ]"
    >
        <div
            aria-hidden
            class="lyrics-backdrop pointer-events-none absolute inset-0 overflow-hidden"
        >
            <div class="lyrics-orb lyrics-orb-a" />
            <div class="lyrics-orb lyrics-orb-b" />
            <div class="lyrics-veil" />
        </div>

        <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            class="absolute right-4 top-4 z-30 rounded-full text-zinc-300 hover:bg-white/10 hover:text-white focus-visible:ring-white/30"
            :aria-label="expanded ? 'Свернуть текст' : 'Развернуть текст на весь экран'"
            :aria-expanded="expanded"
            :title="expanded ? 'Свернуть' : 'На весь экран'"
            @click="emit('toggleExpanded')"
        >
            <Minimize2 v-if="expanded" />
            <Maximize2 v-else />
        </Button>

        <ScrollArea
            ref="scrollArea"
            type="scroll"
            :class="[
                'lyrics-scroll relative z-10',
                expanded
                    ? 'lyrics-scroll--expanded h-full min-h-0'
                    : immersive
                      ? 'lyrics-scroll--immersive'
                      : 'lyrics-scroll--compact',
            ]"
            :viewport-class="
                expanded
                    ? 'px-4 py-14 text-center sm:px-12 sm:py-16'
                    : immersive
                      ? 'text-center text-base leading-relaxed'
                      : 'pr-10 text-sm leading-relaxed'
            "
        >
            <div
                v-if="loading"
                class="py-1.5"
            >
                <TrackLyricsSkeleton />
                <span class="sr-only">Загрузка текста…</span>
            </div>
            <p
                v-else-if="error"
                class="py-1.5 text-red-300"
            >
                Текст недоступен: {{ error }}
            </p>
            <div
                v-else
                :class="linesClass"
            >
                <div
                    v-if="hiddenLinesBefore"
                    aria-hidden
                    class="lyrics-virtual-spacer"
                    :style="{ '--virtual-lines': hiddenLinesBefore }"
                />
                <TrackLyricLine
                    v-for="item in renderedLines"
                    :key="`${item.index}-${item.line.text}`"
                    :index="item.index"
                    :text="item.line.text"
                    :active="item.index === resolvedActiveIndex"
                    :distance="lineDistance(item.index)"
                    :immersive="immersive"
                    :expanded="expanded"
                />
                <div
                    v-if="hiddenLinesAfter"
                    aria-hidden
                    class="lyrics-virtual-spacer"
                    :style="{ '--virtual-lines': hiddenLinesAfter }"
                />
            </div>
        </ScrollArea>
    </div>
</template>

<style scoped>
.lyrics-root {
    --lyrics-view-height: min(36rem, 76vh);
}

.lyrics-root--expanded {
    --lyrics-view-height: 100dvh;
}

.lyrics-scroll--compact,
.lyrics-scroll--immersive {
    height: var(--lyrics-view-height);
}

.lyrics-lines {
    display: flex;
    flex-direction: column;
}

.lyrics-lines--immersive {
    --lyrics-virtual-stride: 6.5rem;
    gap: 3.75rem;
    padding-block: calc(var(--lyrics-view-height) / 2);
}

.lyrics-lines--immersive-wide {
    --lyrics-virtual-stride: 8.5rem;
    gap: 6rem;
    padding-block: calc(var(--lyrics-view-height) / 2);
}

.lyrics-virtual-spacer {
    flex: none;
    height: calc(var(--virtual-lines, 0) * var(--lyrics-virtual-stride, 0px));
}

.lyrics-line {
    width: 40%;
    transform-origin: center center;
    transition: opacity 300ms ease;
}

.lyrics-line--expanded {
    width: 33.3333%;
}

.lyrics-lines--centered {
    min-height: 100%;
    justify-content: center;
    gap: 0.5rem;
}

@media (min-width: 640px) {
    .lyrics-lines--immersive {
        --lyrics-virtual-stride: 7.5rem;
        gap: 4.5rem;
    }

    .lyrics-lines--immersive-wide {
        --lyrics-virtual-stride: 9.5rem;
        gap: 7rem;
    }
}

.lyrics-backdrop {
    background:
        radial-gradient(70% 90% at 10% 10%, var(--track-glow-a), transparent 65%),
        radial-gradient(65% 85% at 90% 15%, var(--track-glow-b), transparent 65%),
        linear-gradient(
            155deg,
            var(--track-hero-from),
            rgb(9 9 11 / 0.35) 48%,
            var(--track-hero-to)
        );
    background-size: 160% 160%;
    animation: lyrics-gradient-pan 18s ease-in-out infinite alternate;
}

.lyrics-orb {
    position: absolute;
    border-radius: 9999px;
    filter: blur(40px);
    opacity: 0.55;
}

.lyrics-orb-a {
    left: -3rem;
    top: -4rem;
    width: 14rem;
    height: 14rem;
    background: var(--track-accent);
    animation: lyrics-orb-a 14s ease-in-out infinite alternate;
}

.lyrics-orb-b {
    right: -2rem;
    bottom: -4rem;
    width: 12rem;
    height: 12rem;
    background: var(--track-glow-b);
    animation: lyrics-orb-b 17s ease-in-out infinite alternate;
}

.lyrics-veil {
    position: absolute;
    inset: 0;
    background: linear-gradient(to bottom, rgb(9 9 11 / 0.15), rgb(9 9 11 / 0.45));
}

@keyframes lyrics-gradient-pan {
    0% {
        background-position: 0% 0%;
    }
    100% {
        background-position: 100% 100%;
    }
}

@keyframes lyrics-orb-a {
    0% {
        transform: translate3d(0, 0, 0) scale(1);
    }
    100% {
        transform: translate3d(5rem, 3rem, 0) scale(1.25);
    }
}

@keyframes lyrics-orb-b {
    0% {
        transform: translate3d(0, 0, 0) scale(1.1);
    }
    100% {
        transform: translate3d(-4rem, -3rem, 0) scale(0.9);
    }
}

@media (prefers-reduced-motion: reduce) {
    .lyrics-backdrop,
    .lyrics-orb {
        animation: none;
    }
}
</style>
