import type { FavoriteTrackProgress } from '@/shared/api'

export interface TrackQueueStatsData {
    total: number
    queued: number
    downloading: number
    downloaded: number
    analyzing: number
    completed: number
    failed: number
    stopped: number
    remaining: number
}

export function computeTrackQueueStats(tracks: FavoriteTrackProgress[]): TrackQueueStatsData {
    const counts = {
        queued: 0,
        downloading: 0,
        downloaded: 0,
        analyzing: 0,
        completed: 0,
        failed: 0,
        stopped: 0,
    }
    for (const track of tracks) {
        switch (track.status) {
            case 'QUEUED':
                counts.queued += 1
                break
            case 'DOWNLOADING':
                counts.downloading += 1
                break
            case 'DOWNLOADED':
                counts.downloaded += 1
                break
            case 'ANALYZING':
                counts.analyzing += 1
                break
            case 'COMPLETED':
                counts.completed += 1
                break
            case 'FAILED':
                counts.failed += 1
                break
            case 'STOPPED':
                counts.stopped += 1
                break
        }
    }
    return {
        total: tracks.length,
        ...counts,
        remaining: counts.queued + counts.downloading + counts.downloaded + counts.analyzing,
    }
}
