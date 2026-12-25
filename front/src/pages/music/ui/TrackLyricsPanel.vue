<script setup lang="ts">
import { computed } from 'vue'
import { resolveActiveLyricIndex, TrackLyrics, type LyricsLine } from '@/entities/track'
import { usePlayerStore } from '@/widgets/player'

const props = withDefaults(
    defineProps<{
        trackId: string
        url: string
        lines: LyricsLine[]
        loading?: boolean
        error?: string
        playing?: boolean
        expanded?: boolean
    }>(),
    {
        loading: false,
        error: '',
        playing: false,
        expanded: false,
    }
)

const emit = defineEmits<{
    toggleExpanded: []
}>()

const player = usePlayerStore()

const isCurrentTrack = computed(() => player.currentTrack?.deezerId === props.trackId)
const activeIndex = computed(() =>
    resolveActiveLyricIndex(
        props.lines,
        isCurrentTrack.value ? player.currentTime : null,
        props.playing
    )
)
</script>

<template>
    <TrackLyrics
        :url="url"
        :lines="lines"
        :loading="loading"
        :error="error"
        :active-index="activeIndex"
        :playing="playing"
        :expanded="expanded"
        @toggle-expanded="emit('toggleExpanded')"
    />
</template>
