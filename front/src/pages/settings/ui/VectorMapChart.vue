<script setup lang="ts">
import { computed, ref } from 'vue'
import {
    Chart as ChartJS,
    LinearScale,
    PointElement,
    Tooltip,
    Legend,
    type ChartData,
    type ChartOptions,
    type Point,
} from 'chart.js'
import zoomPlugin from 'chartjs-plugin-zoom'
import { Scatter, type ChartComponentRef } from 'vue-chartjs'
import type { VectorMapPoint } from '@/shared/api'

ChartJS.register(LinearScale, PointElement, Tooltip, Legend, zoomPlugin)

const props = withDefaults(
    defineProps<{
        points: VectorMapPoint[]
        selectedId?: string | null
        currentTrackId?: string | null
        isPlaying?: boolean
        xLabel?: string
        yLabel?: string
    }>(),
    {
        selectedId: null,
        currentTrackId: null,
        isPlaying: false,
        xLabel: '',
        yLabel: '',
    }
)

const emit = defineEmits<{
    select: [point: VectorMapPoint]
}>()

const chartRef = ref<ChartComponentRef | null>(null)

function isActive(point: VectorMapPoint): boolean {
    return (
        props.selectedId === point.deezerId ||
        (props.isPlaying && props.currentTrackId === point.deezerId)
    )
}

const data = computed<ChartData<'scatter', Point[], unknown>>(() => ({
    datasets: [
        {
            label: 'Треки',
            data: props.points.map((point) => ({ x: point.x, y: point.y })),
            backgroundColor: props.points.map((point) =>
                isActive(point) ? 'rgb(245, 158, 11)' : 'rgba(212, 212, 216, 0.82)'
            ),
            borderColor: props.points.map((point) =>
                isActive(point) ? 'rgb(254, 243, 199)' : 'rgba(24, 24, 27, 0.9)'
            ),
            borderWidth: 1.5,
            pointRadius: props.points.map((point) => (isActive(point) ? 7 : 4)),
            pointHoverRadius: 8,
            pointHitRadius: 12,
        },
    ],
}))

const options = computed<ChartOptions<'scatter'>>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    onClick: (_event, elements) => {
        const index = elements[0]?.index
        if (index == null) return
        const point = props.points[index]
        if (point) emit('select', point)
    },
    onHover: (event, elements, chart) => {
        const target = event.native?.target as HTMLElement | undefined
        const canvas = chart.canvas
        if (canvas) canvas.style.cursor = elements.length ? 'pointer' : 'default'
        if (target && target !== canvas) {
            target.style.cursor = elements.length ? 'pointer' : 'default'
        }
    },
    plugins: {
        legend: { display: false },
        tooltip: {
            backgroundColor: 'rgb(24 24 27)',
            borderColor: 'rgb(63 63 70)',
            borderWidth: 1,
            titleColor: 'rgb(244 244 245)',
            bodyColor: 'rgb(212 212 216)',
            padding: 10,
            displayColors: false,
            callbacks: {
                label: (context) => {
                    const point = props.points[context.dataIndex]
                    if (!point) return ''
                    return [point.title, point.artistName].filter(Boolean).join(' — ')
                },
                afterLabel: (context) => {
                    const point = props.points[context.dataIndex]
                    if (!point?.albumTitle) return ''
                    return point.albumTitle
                },
            },
        },
        zoom: {
            limits: {
                x: { min: 'original', max: 'original' },
                y: { min: 'original', max: 'original' },
            },
            pan: { enabled: true, mode: 'xy' },
            zoom: {
                wheel: { enabled: true },
                pinch: { enabled: true },
                drag: { enabled: false },
                mode: 'xy',
            },
        },
    },
    scales: {
        x: {
            title: {
                display: Boolean(props.xLabel),
                text: props.xLabel,
                color: 'rgb(161 161 170)',
            },
            grid: { color: 'rgba(255, 255, 255, 0.06)' },
            ticks: { color: 'rgb(113 113 122)' },
            border: { color: 'rgba(255, 255, 255, 0.12)' },
        },
        y: {
            title: {
                display: Boolean(props.yLabel),
                text: props.yLabel,
                color: 'rgb(161 161 170)',
            },
            grid: { color: 'rgba(255, 255, 255, 0.06)' },
            ticks: { color: 'rgb(113 113 122)' },
            border: { color: 'rgba(255, 255, 255, 0.12)' },
        },
    },
}))

function resetZoom() {
    chartRef.value?.chart?.resetZoom()
}

defineExpose({ resetZoom })
</script>

<template>
    <div class="relative h-[460px] w-full sm:h-[520px]">
        <Scatter
            ref="chartRef"
            :data="data"
            :options="options"
        />
    </div>
</template>
