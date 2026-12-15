<!-- The show report on the night, to start (S20): tonight's performances whose report you write. -->
<script setup lang="ts">
import type { ReportListRow } from '../../../../shared/show-reports'

const { t } = useT()
const { data, status, error, refresh } = await useAPI<{ rows: ReportListRow[] }>('/api/productions/show-reports/tonight', { key: 'productions:live-reports' })
</script>

<template>
  <PageLive :title="t('productions.report.title')">
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="data"
        class="mx-auto max-w-md"
      >
        <ProductionsShowReportList
          :rows="data.rows"
          show-production
          :to="r => `/live/show-report/${r.performanceId}`"
        />
      </div>
    </DataBoundary>
  </PageLive>
</template>
