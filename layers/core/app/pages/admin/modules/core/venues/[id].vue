<script setup lang="ts">
// One venue (C-16, C-17): its details (VenueDetails), its spaces with kind and capacity (VenueSpaces),
// and the access features of the building and of each space (VenueAccess). Archiving keeps the venue
// on the records that use it and takes it out of pickers and the public site.
import type { Venue, VenueCalls, VenueOption } from '../../../../../utils/venue'

interface Upcoming { id: string, productionId: string, title: string, space: string, startsAt: number }

const { t } = useT()
const { $api } = useNuxtApp()
const route = useRoute()
const base = computed(() => `/api/core/venues/${String(route.params.id)}`)
const { data, status, error, refresh } = await useAPI<{ venue: Venue, kinds: VenueOption[], features: VenueOption[], presets: { id: string, name: string }[], usualPreset: string | null, doorsBeforeMinutes: number, upcoming: Upcoming[], theatreCountry: string }>(base, { key: `core:venue:${String(route.params.id)}` })
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const { offer } = useUndo()
const dates = useDates()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const venue = computed(() => data.value?.venue)

// One call to the venue's routes (the path is built at run time, so it is typed as a string), and a
// change that refreshes the page and offers Undo; the parts share both.
const calls = computed<VenueCalls>(() => ({
  base: base.value,
  api: (path, method, body = {}) => $api<unknown>(`${base.value}${path}` as string, { method, body }),
  run: async (fn, done, undo) => {
    refusal.value = null
    try {
      const result = await fn()
      await refresh()
      if (done) {
        offer(done, undo && (async () => {
          await undo(result)
          await refresh()
        }))
      }
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
  },
}))

// The space window shows a refusal itself, so the page's own notice waits while it is open.
const editingSpace = ref(false)
watch(editingSpace, (now) => {
  if (now) refusal.value = null
})

// A venue cannot be archived while performances still to come are in its spaces; they are listed, to be moved or cancelled first.
const blockedOpen = ref(false)
async function setArchived(archived: boolean) {
  if (archived && data.value?.upcoming.length) {
    blockedOpen.value = true
    return
  }
  if (archived && !await confirm({ verb: t('core.venue.archive'), thing: venue.value!.name, consequence: t('core.venue.archive-consequence'), button: t('core.venue.archive-venue') })) return
  const { api, run } = calls.value
  await run(() => api(archived ? '/archive' : '/restore', 'POST'), archived ? t('core.venue.archived') : t('core.venue.restored'), () => api(archived ? '/restore' : '/archive', 'POST'))
}
</script>

<template>
  <PageFrame
    :title="venue?.name ?? t('core.venue.venue')"
    :trail="[{ label: t('core.venue.venues'), to: '/admin/modules/core/venues' }]"
    width="reading"
  >
    <template #status>
      <StatusBadge
        v-if="venue?.archived"
        tone="neutral"
        :label="t('core.states.archived')"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template v-if="venue && data">
        <RefusalNotice
          v-if="!editingSpace"
          :refusal="refusal"
        />
        <VenueDetails
          :venue="venue"
          :theatre-country="data.theatreCountry"
          :calls="calls"
          @archive="setArchived"
        />
        <VenueSpaces
          v-model:editing="editingSpace"
          :venue="venue"
          :kinds="data.kinds"
          :presets="data.presets"
          :usual-preset="data.usualPreset"
          :doors-before-minutes="data.doorsBeforeMinutes"
          :calls="calls"
          :refusal="refusal"
        />
        <VenueAccess
          :venue="venue"
          :features="data.features"
          :calls="calls"
        />
      </template>
    </DataBoundary>

    <UModal
      v-model:open="blockedOpen"
      :title="t('core.venue.blocked', { name: venue?.name ?? t('core.venue.this-venue') })"
      :description="t('core.venue.description-performances-still-to')"
    >
      <template #body>
        <RecordList :label="t('core.venue.upcoming')">
          <RecordListItem
            v-for="p in data?.upcoming"
            :key="p.id"
            :to="`/console/programme/productions/${p.productionId}`"
            :name="p.title"
            :description="`${dates.dateTime(p.startsAt)} · ${p.space}`"
          />
        </RecordList>
      </template>
      <template #footer>
        <UButton
          :label="t('core.venue.close')"
          color="neutral"
          variant="outline"
          @click="blockedOpen = false"
        />
      </template>
    </UModal>
  </PageFrame>
</template>
