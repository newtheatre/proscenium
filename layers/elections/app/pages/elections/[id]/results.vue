<!-- Results (screen 9): from declaration, each contest's result for the results audience, with the
     turnout against those entitled at close. -->
<script setup lang="ts">
import type { Results } from '../../../../shared/views'

const { t } = useT()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<Results>(() => `/api/elections/${encodeURIComponent(id.value)}/results`, { key: `elections:results:${id.value}` })
const trail = computed(() => [{ label: t('elections.page.title'), to: `/elections/${encodeURIComponent(id.value)}` }])
</script>

<template>
  <PageFrame
    :title="t('elections.results.title')"
    :trail="trail"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: results }">
        <ElectionsResults :results="results" />
      </template>
    </DataBoundary>
  </PageFrame>
</template>
