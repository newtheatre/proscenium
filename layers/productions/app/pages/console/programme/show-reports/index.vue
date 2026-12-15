<!-- Show reports (S8): played performances whose report is still to submit, late first, across the productions you may read. -->
<script setup lang="ts">
import type { ReportListRow } from '../../../../../shared/show-reports'

const { t } = useT()
const { data, status, error, refresh } = await useAPI<{ rows: ReportListRow[] }>('/api/productions/show-reports', { key: 'productions:show-reports' })
</script>

<template>
  <PageFrame
    :title="t('productions.navigation.show-reports.label')"
    :description="t('productions.report.outstanding-help')"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <ProductionsShowReportList
        v-if="data"
        :rows="data.rows"
        show-production
        :to="r => `/console/programme/show-reports/${r.performanceId}`"
      />
    </DataBoundary>
  </PageFrame>
</template>
