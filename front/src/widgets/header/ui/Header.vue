<script setup lang="ts">
const links = [
    {
        url: '/',
        label: 'Home',
    },
    {
        url: '/models',
        label: 'Models',
    },
]
</script>

<template>
    <header>
        <nav class='flex gap-4 p-4 bg-gray-900/50'>
            <RouterLink
                v-for="link in links"
                :to="link.url"
                class="text-white px-2 py-1 rounded-xl"
                active-class="bg-gray-400/40"
            >
                {{ link.label }}
            </RouterLink>
        </nav>
    </header>
</template>
