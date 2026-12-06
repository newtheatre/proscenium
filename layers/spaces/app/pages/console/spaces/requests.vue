<!-- Room booking requests (spec part 5, "Requests"; SP-25 to SP-28, SP-30): the requests this person
     may decide, soonest first in groups by how soon they lapse, each with its clashes and the booker's record. A plain request confirms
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
// Grouped by how soon each lapses; "this week" ends with the theatre's week.
const dates = useDates()
const groups = computed(() => byUrgency(rows.value, ms => dates.toLocal(ms).slice(0, 10), dates.addDays(dates.weekOf(dates.today()), 7))) // not-policy: the date part, and a week's days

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
        <div
          v-else
          class="space-y-6"
        >
          <PageSection
            v-for="g in groups"
            :key="g.id"
            :title="t(`spaces.requests.group.${g.id}`)"
          >
            <RecordList
              :label="t(`spaces.requests.group.${g.id}`)"
              flush
            >
              <SpacesRequestRow
                v-for="r in g.rows"
                :key="r.id"
                :row="r"
                @decide="start(r, $event)"
                @mark-asked="markAsked(r)"
              />
            </RecordList>
          </PageSection>
        </div>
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
