<!-- The workspace's Show reports (S18): each performance's report, read and written in place; the chosen
     performance is in the address, so a link from the report's email opens it. -->
<script setup lang="ts">
import type { ReportListRow } from '../../shared/show-reports'

const props = defineProps<{ productionId: string }>()
const { t } = useT()
const route = useRoute()
const router = useRouter()
const { data, status, error, refresh } = await useAPI<{ rows: ReportListRow[] }>(() => `/api/productions/${encodeURIComponent(props.productionId)}/show-reports`, { key: `productions:show-reports:${props.productionId}` })
const chosen = computed(() => typeof route.query.performance === 'string' ? route.query.performance : null)
const link = (r: ReportListRow) => ({ query: { ...route.query, tab: 'show-reports', performance: r.performanceId } })
const href = (r: ReportListRow) => router.resolve(link(r)).fullPath
const back = computed(() => ({ query: { ...route.query, performance: undefined } }))
</script>

<template>
  <div v-if="chosen">
    <UButton
      variant="link"
      icon="i-lucide-arrow-left"
      :label="t('productions.report.all-performances')"
      :to="back"
      class="mb-4 px-0"
    />
    <ProductionsShowReport :performance-id="chosen" />
  </div>
  <DataBoundary
    v-else
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <ProductionsShowReportList
      v-if="data"
      :rows="data.rows"
      :to="href"
    />
  </DataBoundary>
</template>
