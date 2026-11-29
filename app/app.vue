<script setup lang="ts">
useSeoMeta({
  titleTemplate: title => (title ? `${title} · Proscenium` : 'Proscenium: free theatre management software'),
  description: 'Box office, bar, front of house, membership and your public website in one free, open-source app that runs on your own Cloudflare account.',
  ogType: 'website',
  ogSiteName: 'Proscenium',
  ogImage: `${site.url}/shots/console.webp`,
  ogUrl: site.url,
})
useHead({ link: [{ rel: 'canonical', href: `${site.url}/` }] })
</script>

<template>
  <UApp>
    <SiteHeader />
    <UMain>
      <NuxtPage />
    </UMain>
    <SiteFooter />
  </UApp>
</template>
