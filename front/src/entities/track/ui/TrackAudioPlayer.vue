<script setup lang="ts">
defineProps<{
    src?: string | null
}>()
</script>

<template>
    <audio
        v-if="src"
        :src="src"
        controls
        preload="metadata"
        class="h-8 w-full"
    />
</template>
