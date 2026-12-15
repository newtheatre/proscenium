<!-- Change an election's details and timetable while it is a draft, or scheduled before its first
     stage begins (E5). -->
<script setup lang="ts">
import type { ElectionConsole } from '../../../../../shared/views'

definePageMeta({ layout: 'console' })

const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<ElectionConsole>(() => `/api/elections/${encodeURIComponent(id.value)}`, { key: `elections:election:${id.value}` })
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <ElectionsElectionForm :election="d.election" />
    </template>
  </DataBoundary>
</template>
