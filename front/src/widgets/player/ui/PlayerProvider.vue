<script setup lang="ts">
import { ref } from 'vue'
import { usePlayerAudio } from '../model/use-player-audio'
import { usePlayerStore } from '../model/player-store'
import PlayerBar from './PlayerBar.vue'

const player = usePlayerStore()
const audioRef = ref<HTMLAudioElement | null>(null)
const {
    syncDuration,
    onTimeUpdate,
    onCanPlay,
    onWaiting,
    onPlaying,
    onEnded,
    onError,
    seek
} = usePlayerAudio(audioRef)
</script>

<template>
    <div>
        <div :class="player.hasTrack ? 'pb-28' : ''">
            <slot />
        </div>
        <PlayerBar @seek="seek" />
        <audio ref="audioRef" preload="metadata" class="hidden" @loadedmetadata="syncDuration"
            @durationchange="syncDuration" @timeupdate="onTimeUpdate" @canplay="onCanPlay" @playing="onPlaying"
            @waiting="onWaiting" @ended="onEnded" @error="onError" />
    </div>
</template>
