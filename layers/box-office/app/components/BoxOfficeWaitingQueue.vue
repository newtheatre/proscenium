<!-- The waiting list on a performance's set-up (part 6, "Waiting list"; BO-61): the queue in order,
     who has seats offered and until when, and offering seats to a place by hand, out of turn or once
     automatic offers have stopped. Drawn only for someone who may manage it, and only with a queue. -->
<script setup lang="ts">
interface Entry { id: string, email: string, partySize: number, bandId: string | null, state: string, joinedAt: number, offerExpiresAt: number | null }

const props = defineProps<{ performanceId: string, bands: { id: string, name: string }[] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { dateTime, time } = useDates()
const toast = useToast()
const url = computed(() => `/api/box-office/performances/${encodeURIComponent(props.performanceId)}/waiting-list`)
// Someone without the ability is refused, and the section stays away.
const { data, refresh } = await useAPI<{ entries: Entry[] }>(url, { key: `box-office:waiting:${props.performanceId}`, default: () => ({ entries: [] }) })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const pastOpen = ref(false)
const live = computed(() => (data.value?.entries ?? []).filter(e => e.state === 'waiting' || e.state === 'offered'))
const past = computed(() => (data.value?.entries ?? []).filter(e => e.state !== 'waiting' && e.state !== 'offered'))
const bandName = (id: string | null) => (id ? props.bands.find(b => b.id === id)?.name ?? '' : t('box-office.waiting.queue.any-band'))
const describe = (e: Entry) => [t('box-office.waiting.queue.seats', { count: e.partySize }), bandName(e.bandId), t('box-office.waiting.queue.joined', { when: dateTime(e.joinedAt) })].filter(Boolean).join(' · ')

async function offerSeats(entry: Entry) {
  refusal.value = null
  try {
    await $api(`${url.value}/${encodeURIComponent(entry.id)}/offer`, { method: 'POST', body: {}, headers: { 'idempotency-key': crypto.randomUUID() } })
    toast.add({ title: t('box-office.waiting.queue.offered', { email: entry.email }) })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <PageSection
    v-if="data?.entries.length"
    :title="t('box-office.waiting.queue.title')"
    :description="t('box-office.waiting.queue.description')"
  >
    <RefusalNotice :refusal="refusal" />
    <RecordList
      v-if="live.length"
      :label="t('box-office.waiting.queue.title')"
    >
      <RecordListItem
        v-for="(entry, i) in live"
        :key="entry.id"
        :name="`${i + 1}. ${entry.email}`"
        :description="describe(entry)"
      >
        <UBadge
          v-if="entry.state === 'offered'"
          color="info"
          variant="subtle"
          :label="t('box-office.waiting.queue.offered-until', { until: time(entry.offerExpiresAt!) })"
        />
        <UButton
          v-else
          color="neutral"
          variant="outline"
          size="sm"
          loading-auto
          :label="t('box-office.waiting.queue.offer')"
          @click="offerSeats(entry)"
        />
      </RecordListItem>
    </RecordList>
    <p
      v-else
      class="text-sm text-muted"
    >
      {{ t('box-office.waiting.queue.none-waiting') }}
    </p>
    <CollapsibleDivider
      v-model:open="pastOpen"
      :label="t('box-office.waiting.queue.earlier')"
      :count="past.length"
    >
      <RecordList :label="t('box-office.waiting.queue.earlier')">
        <RecordListItem
          v-for="entry in past"
          :key="entry.id"
          :name="entry.email"
          :description="describe(entry)"
          muted
        >
          <span class="text-sm">{{ t(`box-office.waiting.queue.state.${entry.state}`) }}</span>
        </RecordListItem>
      </RecordList>
    </CollapsibleDivider>
  </PageSection>
</template>
