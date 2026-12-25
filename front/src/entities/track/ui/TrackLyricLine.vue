<script setup lang="ts">
import { computed, type CSSProperties } from 'vue'

const props = withDefaults(
    defineProps<{
        index: number
        text?: string
        active?: boolean
        distance?: number
        immersive?: boolean
        expanded?: boolean
    }>(),
    {
        text: '',
        active: false,
        distance: -1,
        immersive: false,
        expanded: false,
    }
)

function lineScale(distance: number, expanded: boolean): number {
    if (distance === 0) return expanded ? 3 : 2.5
    if (distance === 1) return expanded ? 2.25 : 1.9
    if (distance === 2) return expanded ? 1.75 : 1.5
    const extra = distance - 3
    return expanded
        ? Math.max(0.62, 1.4 - extra * 0.16)
        : Math.max(0.58, 1.2 - extra * 0.16)
}

const lineStyle = computed<CSSProperties | undefined>(() => {
    if (!props.immersive) return undefined
    const distance = props.distance >= 0 ? props.distance : 0
    const base = {
        transform: `scale(${lineScale(distance, props.expanded)})`,
        wordSpacing: '0.05em',
    }

    if (distance === 0) {
        return {
            ...base,
            filter: 'blur(0px)',
            opacity: 1,
            color: 'rgb(255 255 255)',
        }
    }
    if (distance === 1) {
        return {
            ...base,
            filter: 'blur(0.7px)',
            opacity: 0.8,
            color: 'rgb(244 244 245)',
        }
    }
    if (distance === 2) {
        return {
            ...base,
            filter: 'blur(1.5px)',
            opacity: 0.6,
            color: 'rgb(228 228 231)',
        }
    }

    const extra = distance - 3
    return {
        ...base,
        filter: `blur(${Math.min(5, 2.2 + extra * 0.4)}px)`,
        opacity: Math.max(0.16, 0.45 - extra * 0.05),
        color: 'rgb(212 212 216)',
    }
})

const lineClass = computed(() => {
    if (props.immersive) {
        return [
            'lyrics-line mx-auto whitespace-normal break-words px-2 text-base font-medium',
            props.expanded ? 'lyrics-line--expanded' : '',
        ]
    }
    if (props.expanded) {
        return [
            'mx-auto max-w-4xl rounded-xl px-4 py-2 text-center text-lg leading-relaxed transition-colors duration-300 sm:text-2xl sm:leading-relaxed',
            props.active
                ? 'bg-amber-400/10 font-medium text-amber-300'
                : 'text-zinc-200',
        ]
    }
    return [
        'rounded-lg px-2 py-1.5 transition-colors duration-300',
        props.active
            ? 'bg-amber-400/10 font-medium text-amber-300'
            : 'text-zinc-300',
    ]
})
</script>

<template>
    <p
        :data-lyrics-line="index"
        :class="lineClass"
        :style="lineStyle"
    >
        {{ text }}
    </p>
</template>
