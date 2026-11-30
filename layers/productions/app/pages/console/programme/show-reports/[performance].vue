<!-- A performance's show report in the console (S6), reached from the Show reports lists; the performance's
     own page shows the same report in its Show report tab. -->
<script setup lang="ts">
const { t } = useT()
const route = useRoute()
const performanceId = computed(() => String(route.params.performance))
</script>

<template>
  <PageFrame
    :title="t('productions.report.title')"
    :trail="[{ to: '/console/programme/show-reports', label: t('productions.navigation.show-reports.label') }]"
  >
    <ProductionsShowReport :performance-id="performanceId" />
  </PageFrame>
</template>
