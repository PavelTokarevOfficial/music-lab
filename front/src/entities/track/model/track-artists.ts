import type { TrackArtist } from '@/shared/api'

export interface TrackArtistSource {
    artistName?: string | null
    artistDeezerId?: string | null
    artistPicture?: string | null
    artists?: TrackArtist[] | null
}

export function getTrackArtists(track: TrackArtistSource): TrackArtist[] {
    const artists = (track.artists ?? []).filter((artist) =>
        Boolean(artist?.name?.trim())
    )
    if (artists.length) return artists
    if (track.artistName?.trim()) {
        return [
            {
                deezerId: track.artistDeezerId ?? null,
                name: track.artistName.trim(),
                picture: track.artistPicture ?? null,
            },
        ]
    }
    return []
}

export function formatTrackArtists(track: TrackArtistSource): string {
    return getTrackArtists(track)
        .map((artist) => artist.name)
        .join(', ')
}
