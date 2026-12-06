<!-- A bookable (spec part 5, "Rooms and resources"): its details, its week of opening hours and
     what each purpose may do here (SP-06, SP-09, SP-11, SP-12). Pausing stops new requests and
     keeps what is booked; archiving waits until nothing is booked ahead. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Bookable } from '../../../../../components/SpacesBookableDetails.vue'

interface Hours { weekday: number, opensAt: string, closesAt: string }
interface PurposeHere { purposeId: string, name: string, tier: number, approval: 'automatic' | 'approval', allowed: boolean, here: 'automatic' | 'approval' | null }

const { t } = useT()
const route = useRoute()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const undo = useUndo()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<{ bookable: Bookable, hours: Hours[], purposes: PurposeHere[], venues: { id: string, name: string }[], maxLengthMinutes: number, weekStarts: 'monday' | 'sunday', requirementChoices: { options: { value: string, label: string }[], labels: Record<string, string> } }>(() => `/api/spaces/bookables/${id.value}`, { key: `spaces:bookable:${id.value}` })
const trail = computed(() => [{ label: t('spaces.navigation.bookables.label'), to: '/admin/modules/spaces/bookables' }])
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

const STATE_TONE = { active: 'success', paused: 'warning', archived: 'neutral' } as const
const tabs = computed(() => [
  { id: 'details', label: t('spaces.bookable.tabs.details') },
  { id: 'hours', label: t('spaces.bookable.tabs.hours') },
  { id: 'purposes', label: t('spaces.bookable.tabs.purposes') },
  { id: 'people', label: t('spaces.bookable.tabs.people') },
])

// ---- Purposes here

const here = ref<PurposeHere[]>([])
watch(() => data.value?.purposes, (p) => { here.value = (p ?? []).map(x => ({ ...x })) }, { immediate: true })
const hereItems = (p: PurposeHere) => [
  { value: 'follow', label: t('spaces.bookable.purposes.follow', { approval: t(`spaces.purposes.approval.${p.approval}`) }) },
  { value: 'automatic', label: t('spaces.purposes.approval.automatic') },
  { value: 'approval', label: t('spaces.purposes.approval.approval') },
]
const setHere = (p: PurposeHere, v: string) => { p.here = v === 'follow' ? null : v as 'automatic' | 'approval' }

async function savePurposes() {
  refusal.value = null
  try {
    await $api(`/api/spaces/bookables/${id.value}/purposes`, { method: 'PUT', body: { purposes: here.value.map(p => ({ purposeId: p.purposeId, allowed: p.allowed, approval: p.here })) } })
    toast.add({ title: t('spaces.bookable.purposes.saved'), color: 'success' })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}

// ---- State

async function move(to: 'active' | 'paused' | 'archived') {
  refusal.value = null
  const b = data.value!.bookable
  const from = b.state
  try {
    await $api(`/api/spaces/bookables/${b.id}/state`, { method: 'POST', body: { to } })
    undo.offer(t(`spaces.bookable.moved.${to}`, { name: b.name }), async () => {
      await $api(`/api/spaces/bookables/${b.id}/state`, { method: 'POST', body: { to: from } })
      await refresh()
    })
    if (to === 'archived') await navigateTo('/admin/modules/spaces/bookables')
    else await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const actions = computed<DropdownMenuItem[][]>(() => {
  const b = data.value?.bookable
  if (!b || b.state === 'archived') return []
  return [
    [b.state === 'active'
      ? { label: t('spaces.bookable.pause'), icon: 'i-lucide-pause', onSelect: () => { void move('paused') } }
      : { label: t('spaces.bookable.resume'), icon: 'i-lucide-play', onSelect: () => { void move('active') } }],
    [{ label: t('spaces.bookable.archive'), icon: 'i-lucide-archive', color: 'error', onSelect: () => { void move('archived') } }],
  ]
})
// The week in a few words when every open day keeps the same hours, as most rooms do.
function hoursInWords(hours: Hours[]): string {
  if (!hours.length) return t('spaces.bookable.summary.none')
  const [h] = hours
  const days = new Set(hours.map(x => x.weekday)).size
  if (days !== hours.length || hours.some(x => x.opensAt !== h!.opensAt || x.closesAt !== h!.closesAt)) return t('spaces.bookable.summary.set')
  return t(days === 7 ? 'spaces.bookable.summary.every-day' : 'spaces.bookable.summary.some-days', { from: h!.opensAt, to: h!.closesAt, count: days })
}
const summary = computed(() => {
  const b = data.value?.bookable
  if (!b) return []
  return [
    { label: t('spaces.bookable.summary.kind'), value: t(`spaces.bookable.kind.${b.kind}`) },
    { label: t('spaces.bookables.control.label'), value: t(`spaces.bookables.control.${b.control}`) },
    { label: t('spaces.bookable.summary.hours'), value: b.alwaysOpen ? t('spaces.hours.always-open') : hoursInWords(data.value!.hours) },
    ...(b.capacity ? [{ label: t('spaces.bookable.summary.capacity'), value: String(b.capacity) }] : []),
  ]
})
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageRecord
        :title="d.bookable.name"
        :status="{ label: t(`spaces.bookables.state.${d.bookable.state}`), tone: STATE_TONE[d.bookable.state] }"
        :actions="actions"
        :summary="summary"
        record-type="spaces.bookable"
        :record-id="d.bookable.id"
        :tabs="tabs"
        :trail="trail"
      >
        <template
          v-if="refusal"
          #notice
        >
          <RefusalNotice :refusal="refusal" />
        </template>
        <template #tab-details>
          <SpacesBookableDetails
            :bookable="d.bookable"
            :venues="d.venues"
            :fallback-minutes="d.maxLengthMinutes"
            :requirement-choices="d.requirementChoices"
            @saved="refresh()"
          />
        </template>

        <template #tab-hours>
          <SpacesBookableHours
            :bookable-id="d.bookable.id"
            :always-open="d.bookable.alwaysOpen"
            :hours="d.hours"
            :week-starts="d.weekStarts"
            :archived="d.bookable.state === 'archived'"
            @saved="refresh()"
          />
        </template>

        <template #tab-purposes>
          <div class="max-w-3xl space-y-4">
            <EmptyState
              v-if="!here.length"
              :title="t('spaces.bookable.purposes.empty')"
              icon="i-lucide-list-ordered"
              :action="{ label: t('spaces.bookable.purposes.set-up'), to: '/admin/modules/spaces/purposes' }"
            />
            <RecordList
              v-else
              :label="t('spaces.bookable.tabs.purposes')"
            >
              <RecordListItem
                v-for="p in here"
                :key="p.purposeId"
                :name="p.name"
                :description="t('spaces.purposes.tier', { tier: p.tier })"
              >
                <template #leading>
                  <UCheckbox
                    v-model="p.allowed"
                    :aria-label="t('spaces.bookable.purposes.allowed', { name: p.name })"
                  />
                </template>
                <USelect
                  v-if="p.allowed"
                  :model-value="p.here ?? 'follow'"
                  :items="hereItems(p)"
                  class="sm:w-64"
                  :aria-label="t('spaces.bookable.purposes.approval-for', { name: p.name })"
                  @update:model-value="setHere(p, $event as string)"
                />
                <span
                  v-else
                  class="text-sm text-muted"
                >{{ t('spaces.bookable.purposes.not-here') }}</span>
              </RecordListItem>
            </RecordList>
            <UButton
              v-if="here.length"
              :label="t('spaces.save')"
              :disabled="d.bookable.state === 'archived'"
              loading-auto
              @click="savePurposes"
            />
          </div>
        </template>
        <template #tab-people>
          <SpacesBookablePeople :bookable-id="id" />
        </template>
      </PageRecord>
    </template>
  </DataBoundary>
</template>
