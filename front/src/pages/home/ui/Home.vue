<script setup lang="ts">
import { onMounted, ref } from 'vue'

const pingResponse = ref('')
const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000'

onMounted(async () => {
    const response = await fetch(`${apiUrl}/ping`)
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
