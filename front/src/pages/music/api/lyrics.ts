import type { LyricsLine } from '@/entities/track'

interface LyricsDocument {
    lines?: LyricsLine[]
    text?: string
}

export function lyricsQueryKey(url: string) {
    return ['lyrics', url] as const
}

export async function fetchLyrics(url: string): Promise<LyricsLine[]> {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const document = (await response.json()) as LyricsDocument
    return Array.isArray(document.lines)
        ? document.lines
        : String(document.text ?? '')
              .split('\n')
              .filter(Boolean)
              .map((text) => ({ text }))
}
