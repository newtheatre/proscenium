<!-- Open campaigns as cards (FR-09, FR-13): each links to its page and shows its progress where the
     campaign shows it. Used by Support us and by a production's page. -->
<script setup lang="ts">
export interface OpenCampaign { slug: string, title: string, summary: string, progress: { raisedMinor: number, targetMinor: number | null, currency: string } | null }

defineProps<{ campaigns: OpenCampaign[] }>()
</script>

<template>
  <div class="grid gap-4 sm:grid-cols-2">
    <UPageCard
      v-for="c in campaigns"
      :key="c.slug"
      :to="`/support/${c.slug}`"
      :title="c.title"
      :description="c.summary"
    >
      <FundraisingProgress
        v-if="c.progress"
        :progress="c.progress"
      />
    </UPageCard>
  </div>
</template>
