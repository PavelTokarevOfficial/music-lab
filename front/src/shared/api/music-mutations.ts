import { useMutation, useQueryClient } from '@tanstack/vue-query'
import {
    addFavoriteArtist,
    addFavoritePlaylist,
    addFavoriteTrack,
    deleteTrackCompletely,
    removeFavoriteArtist,
    removeFavoritePlaylist,
    removeFavoriteTrack,
    retryAdminTrack,
    retryTrack,
    setAdminTrackAnalysis,
    setTrackAnalysis,
    type AnalysisAction,
    type AnalysisKind,
    type DeezerArtist,
    type DeezerChartPlaylist,
    type DeezerTrack,
    type FavoriteArtist,
    type FavoritePlaylist,
    type FavoriteTrackProgress,
} from './music'
import {
    applyAdminTrackUpdate,
    applyFavoriteArtistAdded,
    applyFavoriteArtistRemoved,
    applyFavoritePlaylistAdded,
    applyFavoritePlaylistRemoved,
    applyFavoriteTrackAdded,
    applyFavoriteTrackRemoved,
    applyMusicTrack,
    applyPermanentTrackDelete,
} from './music-cache'

export type FavoriteTrackMutationInput =
    | { action: 'add'; track: DeezerTrack | FavoriteTrackProgress }
    | { action: 'remove'; deezerId: string }

export function useFavoriteTrackMutation() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: async (input: FavoriteTrackMutationInput) => {
            if (input.action === 'remove') {
                await removeFavoriteTrack(input.deezerId)
                return { action: 'remove' as const, deezerId: input.deezerId }
            }
            const track = await addFavoriteTrack(input.track)
            return { action: 'add' as const, track }
        },
        onSuccess: (result) => {
            if (result.action === 'remove') {
                applyFavoriteTrackRemoved(queryClient, result.deezerId)
            } else {
                applyFavoriteTrackAdded(queryClient, result.track)
            }
        },
    })
}

export type FavoriteArtistMutationInput =
    | { action: 'add'; artist: DeezerArtist | FavoriteArtist }
    | { action: 'remove'; deezerId: string }

export function useFavoriteArtistMutation() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: async (input: FavoriteArtistMutationInput) => {
            if (input.action === 'remove') {
                await removeFavoriteArtist(input.deezerId)
                return { action: 'remove' as const, deezerId: input.deezerId }
            }
            const artist = await addFavoriteArtist(input.artist)
            return { action: 'add' as const, artist }
        },
        onSuccess: (result) => {
            if (result.action === 'remove') {
                applyFavoriteArtistRemoved(queryClient, result.deezerId)
            } else {
                applyFavoriteArtistAdded(queryClient, result.artist)
            }
        },
    })
}

export type FavoritePlaylistMutationInput =
    | { action: 'add'; playlist: DeezerChartPlaylist | FavoritePlaylist }
    | { action: 'remove'; deezerId: string }

export function useFavoritePlaylistMutation() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: async (input: FavoritePlaylistMutationInput) => {
            if (input.action === 'remove') {
                await removeFavoritePlaylist(input.deezerId)
                return { action: 'remove' as const, deezerId: input.deezerId }
            }
            const playlist = await addFavoritePlaylist(input.playlist)
            return { action: 'add' as const, playlist }
        },
        onSuccess: (result) => {
            if (result.action === 'remove') {
                applyFavoritePlaylistRemoved(queryClient, result.deezerId)
            } else {
                applyFavoritePlaylistAdded(queryClient, result.playlist)
            }
        },
    })
}

export interface TrackAnalysisMutationInput {
    deezerId: string
    kind: AnalysisKind
    action: AnalysisAction
}

export function useTrackAnalysisMutation() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: (input: TrackAnalysisMutationInput) =>
            setTrackAnalysis(input.deezerId, input.kind, input.action),
        onSuccess: (track) => {
            applyMusicTrack(queryClient, track)
        },
    })
}

export function useRetryTrackMutation() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: (deezerId: string) => retryTrack(deezerId),
        onSuccess: (track) => {
            applyMusicTrack(queryClient, track)
        },
    })
}

export function useDeleteTrackMutation() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: (deezerId: string) => deleteTrackCompletely(deezerId),
        onSuccess: (_result, deezerId) => {
            applyPermanentTrackDelete(queryClient, deezerId)
        },
    })
}

export function useAdminTrackAnalysisMutation() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: (input: TrackAnalysisMutationInput) =>
            setAdminTrackAnalysis(input.deezerId, input.kind, input.action),
        onSuccess: (track: FavoriteTrackProgress) => {
            applyAdminTrackUpdate(queryClient, track)
        },
    })
}

export function useRetryAdminTrackMutation() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: (deezerId: string) => retryAdminTrack(deezerId),
        onSuccess: (track: FavoriteTrackProgress) => {
            applyAdminTrackUpdate(queryClient, track)
        },
    })
}
