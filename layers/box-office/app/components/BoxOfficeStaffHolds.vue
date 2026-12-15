<!-- Staff holds on a performance's set-up (BO-36; part 6, "Staff holds"): places kept off sale with a
     label and an optional end, sold from at the till or given back. Drawn only for someone who may
     manage holds. -->
<script setup lang="ts">
import type { HoldBand, StaffHold } from '../composables/useStaffHolds'

const props = defineProps<{ performanceId: string }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const { dateTime } = useDates()
const { offer } = useUndo()
const { toRefusal } = useRefusal()
const url = computed(() => `/api/box-office/performances/${encodeURIComponent(props.performanceId)}/holds`)
// Someone without the ability is refused, and the section stays away.
const { data, error, refresh } = await useAPI<{ holds: StaffHold[], bands: HoldBand[] }>(url, { key: `box-office:holds:${props.performanceId}` })
const changed = async () => {
  await refresh()
  emit('changed')
}
const { place, change, giveBack } = useStaffHolds(() => props.performanceId, changed)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

const open = ref(false)
const editing = ref<StaffHold | null>(null)
function start(hold: StaffHold | null) {
  editing.value = hold
  open.value = true
}
const save = (form: Parameters<typeof place>[0]) => (editing.value ? change(editing.value, form) : place(form))

const several = computed(() => (data.value?.bands.length ?? 0) > 1)
function describe(h: StaffHold): string {
  return [
    t('box-office.holds.places', { count: h.held }),
    several.value ? h.band : '',
    h.endsAt ? t('box-office.holds.until', { when: dateTime(h.endsAt) }) : t('box-office.holds.no-end'),
    h.heldBy ? t('box-office.holds.by', { name: h.heldBy }) : '',
  ].filter(Boolean).join(' · ')
}
const nameOf = (h: StaffHold) => h.label || t('box-office.holds.unlabelled')

async function back(h: StaffHold) {
  refusal.value = null
  try {
    const undo = await giveBack(h)
    offer(t('box-office.holds.given-back', { count: h.held }), undo)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const actions = (h: StaffHold) => [
  { label: t('box-office.holds.sell'), icon: 'i-lucide-ticket', to: `/console/box-office/sell?hold=${encodeURIComponent(h.id)}` },
  { label: t('box-office.holds.change'), icon: 'i-lucide-pencil', onSelect: () => start(h) },
  { label: t('box-office.holds.give-back'), icon: 'i-lucide-lock-open', onSelect: () => back(h) },
]
</script>

<template>
  <PageSection
    v-if="data && !error"
    :title="t('box-office.holds.title')"
    :description="t('box-office.holds.description')"
  >
    <template #actions>
      <UButton
        v-if="data.bands.length"
        color="neutral"
        variant="outline"
        size="sm"
        icon="i-lucide-lock"
        :label="t('box-office.holds.new')"
        @click="start(null)"
      />
    </template>
    <RefusalNotice :refusal="refusal" />
    <RecordList
      v-if="data.holds.length"
      :label="t('box-office.holds.title')"
      :flush="!refusal"
    >
      <RecordListItem
        v-for="h in data.holds"
        :key="h.id"
        :name="nameOf(h)"
        :description="describe(h)"
      >
        <RowActions
          :items="actions(h)"
          :label="t('box-office.holds.actions', { name: nameOf(h) })"
        />
      </RecordListItem>
    </RecordList>
    <p
      v-else
      class="text-sm text-muted"
    >
      {{ t('box-office.holds.none') }}
    </p>
    <BoxOfficeHoldDialog
      v-model:open="open"
      :bands="data.bands"
      :hold="editing"
      :save="save"
    />
  </PageSection>
</template>
