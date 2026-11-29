<!-- Results (screen 14e): what was declared, as the results audience sees it. Challenges, making
     final by hand, voiding and applying to a post come with their stories. -->
<script setup lang="ts">
import type { Results } from '../../shared/views'

const props = defineProps<{ electionId: string }>()

const { data, status, error, refresh } = await useAPI<Results>(`/api/elections/${encodeURIComponent(props.electionId)}/results`, { key: `elections:results:${props.electionId}` })
</script>

<template>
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
</template>
