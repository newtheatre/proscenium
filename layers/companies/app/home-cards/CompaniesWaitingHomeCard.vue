<!-- The console card "Waiting on companies" (part 5): engagements with a query, a settlement, guest names or terms outstanding. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('companies.home-card.waiting', { count: count ?? 0 }) }}
    </p>
    <UButton
      to="/console/companies/engagements"
      :label="t('companies.home-card.waiting-action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
