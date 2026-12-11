<script setup lang="ts">
import { onMounted, ref } from 'vue'

const pingResponse = ref('')

onMounted(async () => {
    const response = await fetch('http://localhost:3000/ping')
    pingResponse.value = await response.text()
    console.log(response)
})
</script>

<template>
    <main class='p-4'>
        <span class='text-white'>Home</span>
        <div class='text-white'>{{ pingResponse }}</div>
    </main>
</template>
