export function formatTrackDuration(seconds?: number | null): string {
    if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return ''
    const total = Math.floor(seconds)
    const minutes = Math.floor(total / 60)
    const rest = total % 60
    return `${minutes}:${String(rest).padStart(2, '0')}`
}

export function formatTrackDate(value?: string | null): string {
    if (!value) return ''
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return ''
    return new Intl.DateTimeFormat('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    }).format(date)
}

export function formatTrackDateTime(value?: string | null): string {
    if (!value) return ''
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return ''
    return new Intl.DateTimeFormat('ru-RU', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date)
}

export function formatProcessingTime(ms?: number | null): string {
    if (ms == null || !Number.isFinite(ms) || ms < 0) return ''
    if (ms < 1000) return `${Math.round(ms)} мс`
    return `${(ms / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} с`
}

export function formatTrackRank(rank?: number | null): string {
    if (rank == null || !Number.isFinite(rank)) return ''
    return new Intl.NumberFormat('ru-RU').format(rank)
}
