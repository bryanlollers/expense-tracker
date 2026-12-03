<script setup lang="ts">
const auth = useAuthStore()
const route = useRoute()
const workspaceKey = computed(() =>
  route.meta.layout === 'auth' ? undefined : auth.user?.id,
)
</script>

<template>
  <a
    href="#main-content"
    class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3"
    >Skip to content</a
  >
  <NuxtLayout :key="workspaceKey"><NuxtPage /></NuxtLayout>
</template>
