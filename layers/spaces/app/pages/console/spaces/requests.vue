<!-- Room booking requests (spec part 5, "Requests"; SP-25 to SP-28, SP-30): the requests this person
     may decide, soonest first, each with its clashes and the booker's record. A plain request confirms
     at once with Undo; otherwise confirm or decline with a note the booker is sent; for a room booked elsewhere, mark it asked, then confirm with the
     owner's reference. A request that is the viewer's own is shown, but someone else decides it. -->
<script setup lang="ts">
import type { RequestRow } from '../../../components/SpacesRequestRow.vue'

const { t } = useT()
const { $api } = useNuxtApp()
const toast = useToast()

const { data, status, error, refresh } = await useAPI<{ requests: Omit<RequestRow, 'dates'>[] }>('/api/spaces/requests', { key: 'spaces:requests' })

// A7: a series is one request, shown once with how many of its dates wait.
const rows = computed(() => onePerSeries(data.value?.requests ?? []))

const { deciding, open, start } = useDecideRequest(() => refresh())
async function markAsked(row: RequestRow) {
  try {
    await $api(`/api/spaces/bookings/${row.id}/placed`, { method: 'POST', body: {} })
    toast.add({ title: t('spaces.requests.asked-done'), color: 'success' })
    await refresh()
  }
  catch (e) {
    const refused = toRefusal(e)
    toast.add({ title: refused.reason, description: refused.remedy, color: 'error' })
  }
}
</script>

<template>
  <PageFrame
    :title="t('spaces.navigation.requests.label')"
    :description="t('spaces.requests.description')"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <EmptyState
          v-if="!d.requests.length"
          icon="i-lucide-inbox"
          :title="t('spaces.requests.empty')"
          :description="t('spaces.requests.empty-why')"
        />
        <RecordList
          v-else
          :label="t('spaces.navigation.requests.label')"
        >
          <SpacesRequestRow
            v-for="r in rows"
            :key="r.id"
            :row="r"
            @decide="start(r, $event)"
            @mark-asked="markAsked(r)"
          />
        </RecordList>
      </template>
    </DataBoundary>

    <SpacesDecideDialog
      v-model:open="open"
      :row="deciding?.row ?? null"
      :verb="deciding?.verb ?? 'confirm'"
      @decided="refresh()"
    />
  </PageFrame>
</template>
