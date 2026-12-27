<script setup lang="ts">
import FeatureFlagsPanel from './FeatureFlagsPanel.vue'
</script>

<template>
    <div>
        <h1 class="text-2xl font-bold">Фичефлаги</h1>
        <p class="mt-2 text-sm text-zinc-400">
            Глобальные параметры хранятся в базе данных и применяются к новым трекам.
        </p>
        <FeatureFlagsPanel />
    </div>
</template>
