<script setup lang="ts">
withDefaults(
    defineProps<{
        title?: string
        subtitle?: string
        image?: string | null
        loading?: boolean
        error?: string
    }>(),
    {
        title: '',
        subtitle: '',
        image: null,
        loading: false,
        error: '',
    }
)
</script>

<template>
    <div>
        <p
            v-if="loading"
            class="mt-8 text-zinc-400"
        >
            Загрузка…
        </p>
        <p
            v-if="error"
            class="mt-8 rounded-xl bg-red-950 px-4 py-3 text-red-200"
        >
            {{ error }}
        </p>
        <header
            v-if="title"
            class="mt-6 flex items-end gap-5"
        >
            <img
                v-if="image"
                :src="image"
                :alt="title"
                class="h-36 w-36 shrink-0 rounded-xl object-cover"
            />
            <div class="min-w-0">
                <h1 class="text-3xl font-bold">{{ title }}</h1>
                <p
                    v-if="subtitle"
                    class="mt-2 text-zinc-400"
                >
                    {{ subtitle }}
                </p>
            </div>
        </header>
    </div>
</template>
