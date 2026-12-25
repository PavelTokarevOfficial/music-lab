export interface LyricsLine {
    text?: string
    start?: number
    end?: number
}

export function resolveActiveLyricIndex(
    lines: LyricsLine[],
    currentTime: number | null | undefined,
    playing: boolean
): number {
    if (currentTime == null) return -1
    let index = -1
    for (let i = 0; i < lines.length; i += 1) {
        const start = lines[i]?.start
        if (typeof start !== 'number') continue
        if (start <= currentTime) index = i
        else if (index >= 0) break
    }
    if (index < 0 && playing && lines.length) return 0
    return index
}
