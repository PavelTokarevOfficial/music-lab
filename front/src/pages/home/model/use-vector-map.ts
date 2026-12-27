import { computed, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { fetchVectorMap, musicKeys, queryErrorMessage, type VectorMapPoint } from '@/shared/api'
import { usePlayerStore, type PlayerTrack } from '@/widgets/player'

function percent(value: number | undefined): string {
    if (!Number.isFinite(value ?? NaN)) return '0%'
    return `${((value ?? 0) * 100).toFixed(1)}%`
}

export function useVectorMap() {
    const player = usePlayerStore()
    const queryClient = useQueryClient()
    const query = useQuery({
        queryKey: musicKeys.vectorMap(),
        queryFn: fetchVectorMap,
    })
    const playbackError = ref('')
    const selectedId = ref<string | null>(null)

    const result = computed(() => query.data.value ?? null)
    const loading = computed(() => query.isPending.value)
    const error = computed(() =>
        query.error.value
            ? queryErrorMessage(
                  query.error.value,
                  'Не удалось загрузить карту векторного представления'
              )
            : ''
    )
    const points = computed(() => result.value?.points ?? [])
    const summary = computed(
        () =>
            result.value?.summary ?? {
                trackCount: 0,
                explainedVarianceRatio: [0, 0] as [number, number],
            }
    )
    const selectedPoint = computed(
        () => points.value.find((point) => point.deezerId === selectedId.value) ?? null
    )
    const currentTrackId = computed(() => player.currentTrack?.deezerId ?? null)
    const isPlaying = computed(() => player.isPlaying)
    const xLabel = computed(() => {
        const ratio = summary.value.explainedVarianceRatio?.[0]
        return ratio != null ? `PC1 · ${percent(ratio)}` : 'PC1'
    })
    const yLabel = computed(() => {
        const ratio = summary.value.explainedVarianceRatio?.[1]
        return ratio != null ? `PC2 · ${percent(ratio)}` : 'PC2'
    })
    const queue = computed<PlayerTrack[]>(() =>
        points.value
            .filter((point) => Boolean(point.publicUrl))
            .map((point) => ({
                deezerId: point.deezerId,
                title: point.title,
                artistName: point.artistName,
                albumCoverMedium: point.albumCoverMedium,
                albumCover: point.albumCover,
                publicUrl: point.publicUrl,
            }))
    )

    async function load() {
        await queryClient.resetQueries({ queryKey: musicKeys.vectorMap() })
    }

    function playPoint(point: VectorMapPoint) {
        selectedId.value = point.deezerId
        playbackError.value = ''
        if (!point.publicUrl) {
            playbackError.value = 'Аудио трека ещё недоступно для воспроизведения'
            return
        }
        const track = queue.value.find((item) => item.deezerId === point.deezerId)
        if (!track) {
            playbackError.value = 'Трек не найден в очереди карты'
            return
        }
        player.playFromQueue(queue.value, track)
    }

    function selectNeighbor(deezerId: string) {
        const point = points.value.find((item) => item.deezerId === deezerId)
        if (point) playPoint(point)
    }

    watch(points, (list) => {
        if (selectedId.value && !list.some((point) => point.deezerId === selectedId.value)) {
            selectedId.value = null
        }
    })

    return {
        result,
        points,
        summary,
        selectedPoint,
        selectedId,
        currentTrackId,
        isPlaying,
        loading,
        error,
        playbackError,
        xLabel,
        yLabel,
        load,
        playPoint,
        selectNeighbor,
    }
}
