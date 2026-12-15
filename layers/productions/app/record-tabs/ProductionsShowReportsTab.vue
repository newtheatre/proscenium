<!-- The Show reports tab on a production (S5): each performance and its report's state. -->
<script setup lang="ts">
import type { ReportListRow } from '../../shared/show-reports'

const props = defineProps<{ recordId: string }>()
const { data, status, error, refresh } = await useAPI<{ rows: ReportListRow[] }>(() => `/api/productions/${encodeURIComponent(props.recordId)}/show-reports`, { key: `productions:show-reports:${props.recordId}` })
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <ProductionsShowReportList
      v-if="data"
      :rows="data.rows"
      :to="r => `/console/programme/show-reports/${r.performanceId}`"
    />
  </DataBoundary>
</template>
