<script setup lang="ts">
</script>

<template>
    <header>
        <nav class='flex gap-4 p-4 bg-gray-900/50'>
            <RouterLink
                to="/"
                class="text-white px-2 py-1 rounded-xl"
                active-class="bg-gray-400/40"
            >
                Music Lab
            </RouterLink>
            <RouterLink
                to="/music"
                class="text-white px-2 py-1 rounded-xl"
                active-class="bg-gray-400/40"
            >
                Музыка
            </RouterLink>
        </nav>
    </header>
</template>
