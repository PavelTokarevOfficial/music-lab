<script setup lang="ts">
import { Header } from '@/widgets/header'
import { ToastProvider } from 'reka-ui'
import { Toaster } from '@/shared/ui/toast'
</script>

<template>
    <ToastProvider :duration="5000" :limit="4">
        <Header />
        <RouterView />
        <Toaster />
    </ToastProvider>
</template>
