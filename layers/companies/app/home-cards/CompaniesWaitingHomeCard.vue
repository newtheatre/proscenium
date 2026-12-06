<!-- The console card "Waiting on companies" (part 5): engagements with a query, a settlement, guest names or terms outstanding. -->
<script setup lang="ts">
defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <HomeCardLink
    :text="t('companies.home-card.waiting', { count: count ?? 0 })"
    to="/console/companies/engagements"
    :action="t('companies.home-card.waiting-action')"
  />
</template>
