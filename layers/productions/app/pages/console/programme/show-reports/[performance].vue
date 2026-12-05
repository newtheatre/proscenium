<!-- A performance's show report in the console (S6), reached from the Show reports lists; the performance's
     own page shows the same report in its Show report tab. The title says whose show and when. -->
<script setup lang="ts">
const { t } = useT()
const { dateTime } = useDates()
const route = useRoute()
const performanceId = computed(() => String(route.params.performance))
const { data } = await useShowReport(performanceId)
const title = computed(() => data.value ? t('productions.report.title-of', { production: data.value.performance.productionTitle }) : t('productions.report.title'))
useSeoMeta({ title })
</script>

<template>
  <PageFrame
    :title="title"
    :description="data ? dateTime(data.performance.startsAt) : undefined"
    :trail="[{ to: '/console/programme/show-reports', label: t('productions.navigation.show-reports.label') }]"
  >
    <ProductionsShowReport :performance-id="performanceId" />
  </PageFrame>
</template>
