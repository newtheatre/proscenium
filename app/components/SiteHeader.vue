<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

const items: NavigationMenuItem[] = [
  { label: 'Features', active: false, to: '/#features' },
  { label: 'Set it up', active: false, to: '/#setup' },
  { label: 'Costs', active: false, to: '/#costs' },
  { label: 'Hosted', active: false, to: '/#hosted' },
  { label: 'Questions', active: false, to: '/#questions' },
]
</script>

<template>
  <UHeader to="/" :ui="{ center: 'flex-1 justify-center' }">
    <template #title>
      <SiteLogo />
    </template>

    <UNavigationMenu :items="items" variant="link" />

    <template #right>
      <UColorModeButton />
      <UButton
        :to="site.repo"
        target="_blank"
        icon="i-simple-icons-github"
        color="neutral"
        variant="ghost"
        aria-label="Proscenium on GitHub"
      />
      <UButton :to="site.deploy" target="_blank" label="Deploy" class="hidden sm:inline-flex" />
    </template>

    <template #body>
      <UNavigationMenu :items="items" orientation="vertical" class="-mx-2.5" />
      <UButton :to="site.deploy" target="_blank" label="Deploy to Cloudflare" block class="mt-4" />
    </template>
  </UHeader>
</template>
