<!-- One crew call (festival-ready changes, part 5, "Crew call"): Details (dates, season, perks
     rules), Questions (the form volunteers answer once, in forms' slot, and which question is which),
     Crew (who signed up and whether they have answered), Shifts, and Perks (counts, FH-50). The
     primary action follows the lifecycle; a refusal shows above the tabs, whichever is open. -->
<script setup lang="ts">
import type { CrewCallPerks } from '../../../../components/FrontOfHouseCrewCallPerks.vue'

type State = 'draft' | 'open' | 'closed' | 'archived'
interface CrewMember { accountId: string, name: string, shifts: number, minutes: number, answered: boolean }
interface CrewShift { id: string, title: string | null, productionTitle: string | null, dutyName: string, callAt: number, endsAt: number, places: number, placesTaken: number, state: string }
interface Call {
  id: string
  name: string
  seasonId: string | null
  seasonName: string | null
  startsOn: string
  endsOn: string
  tshirtMinShifts: number | null
  mealMinMinutes: number | null
  mealsOnRequest: boolean
  state: State
  shifts: number
  crew: number
  questions: boolean
  crewList: CrewMember[]
  shiftList: CrewShift[]
}

const { t } = useT()
const write = useAct()
const { toRefusal } = useRefusal()
const toast = useToast()
const dates = useDates()
const route = useRoute()
const id = computed(() => String(route.params.id))
const path = computed(() => `/api/front-of-house/crew-calls/${encodeURIComponent(id.value)}`)
const { data, status, error, refresh } = await useAPI<Call>(() => path.value, { key: `front-of-house:crew-call:${id.value}` })
const { data: perks, refresh: refreshPerks } = await useAPI<CrewCallPerks>(() => `${path.value}/perks`, { key: `front-of-house:crew-call-perks:${id.value}` })
const { data: choices } = await useAPI<{ seasons: { id: string, name: string }[] }>('/api/front-of-house/choices', { key: 'front-of-house:choices' })

const TONE = { draft: 'neutral', open: 'success', closed: 'warning', archived: 'neutral' } as const
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

const moving = ref(false)
async function move(to: State) {
  refusal.value = null
  moving.value = true
  try {
    await write(`${path.value}/state`, { method: 'POST', body: { to } })
    toast.add({ title: t(`front-of-house.crew-calls.moved.${to}`), color: 'success' })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    moving.value = false
  }
}
const primary = computed(() => {
  const d = data.value
  if (!d) return null
  const loading = moving.value
  if (d.state === 'draft') return { label: t('front-of-house.crew-calls.open'), icon: 'i-lucide-circle-play', hint: d.questions ? undefined : t('front-of-house.crew-calls.open-without-questions'), loading, run: () => move('open') }
  if (d.state === 'open') return { label: t('front-of-house.crew-calls.close'), icon: 'i-lucide-circle-stop', loading, run: () => move('closed') }
  if (d.state === 'closed') return { label: t('front-of-house.crew-calls.archive'), icon: 'i-lucide-archive', loading, run: () => move('archived') }
  return null
})
const actions = computed(() => data.value?.state === 'closed' ? [[{ label: t('front-of-house.crew-calls.reopen'), icon: 'i-lucide-rotate-ccw', onSelect: () => { void move('open') } }]] : [])
const summary = computed(() => {
  const d = data.value
  if (!d) return []
  return [
    { label: t('front-of-house.crew-calls.days'), value: dates.range(d.startsOn, d.endsOn) },
    { label: t('front-of-house.crew-calls.season'), value: d.seasonName ?? t('front-of-house.crew-calls.no-season') },
    { label: t('front-of-house.crew-calls.tab.shifts'), value: String(d.shifts) },
    { label: t('front-of-house.crew-calls.tab.crew'), value: String(d.crew) },
  ]
})
const trail = computed(() => [{ label: t('front-of-house.navigation.crew-calls.label'), to: '/console/front-of-house/crew-calls' }])
const tabs = computed(() => [
  { id: 'details', label: t('front-of-house.crew-calls.tab.details') },
  { id: 'questions', label: t('front-of-house.crew-calls.tab.questions') },
  { id: 'crew', label: t('front-of-house.crew-calls.tab.crew') },
  { id: 'shifts', label: t('front-of-house.crew-calls.tab.shifts') },
  { id: 'perks', label: t('front-of-house.crew-calls.tab.perks') },
])

// Which question is which, chosen from the attached form's questions; the template's keys by default.
const ROLES = ['tshirtSize', 'mealDays', 'dietaryNeed'] as const
const UNSET = 'unset'
const roles = reactive<Record<typeof ROLES[number], string>>({ tshirtSize: UNSET, mealDays: UNSET, dietaryNeed: UNSET })
watch(perks, (p) => {
  if (p) for (const r of ROLES) roles[r] = p.roles[r] ?? UNSET
}, { immediate: true })
const questionItems = computed(() => [{ value: UNSET, label: t('front-of-house.crew-calls.roles.none') }, ...(perks.value?.questions ?? []).map(q => ({ value: q.key, label: q.label }))])
async function saveRoles() {
  refusal.value = null
  try {
    await write(path.value, { method: 'PATCH', body: { questionRoles: Object.fromEntries(ROLES.filter(r => roles[r] !== UNSET).map(r => [r, roles[r]])) } })
    toast.add({ title: t('front-of-house.crew-calls.roles.saved'), color: 'success' })
    await refreshPerks()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}

const hours = (minutes: number) => t('front-of-house.crew-calls.hours', { count: Math.round(minutes / 6) / 10 }) // not-policy: minutes to hours, to one place
const shiftName = useShiftName()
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
        :title="d.name"
        :status="{ label: t(`front-of-house.crew-call-states.${d.state}`), tone: TONE[d.state] }"
        :actions="actions"
        :summary="summary"
        record-type="front-of-house.crew-call"
        :record-id="d.id"
        :tabs="tabs"
        :trail="trail"
        :primary="primary ?? undefined"
        @primary="primary?.run()"
      >
        <template #notice>
          <RefusalNotice
            v-if="refusal"
            :refusal="refusal"
          />
        </template>
        <template #tab-details>
          <FrontOfHouseCrewCallDetails
            v-model:refusal="refusal"
            :call="d"
            :path="path"
            :seasons="choices?.seasons ?? []"
            :refresh="refresh"
          />
        </template>
        <template #tab-questions>
          <div class="space-y-4">
            <p class="text-sm text-muted">
              {{ t('front-of-house.crew-calls.questions-help') }}
            </p>
            <FormsSlotForms
              slot-id="front-of-house.crew-call"
              :subject="d.id"
            />
            <UForm
              v-if="perks?.questions.length"
              class="max-w-xl space-y-4"
              :state="roles"
              novalidate
              @submit="saveRoles"
            >
              <FieldGroup :title="t('front-of-house.crew-calls.roles.title')">
                <UFormField
                  v-for="r in ROLES"
                  :key="r"
                  :name="r"
                  :label="t(`front-of-house.crew-calls.roles.${r}`)"
                >
                  <USelect
                    v-model="roles[r]"
                    :items="questionItems"
                    value-key="value"
                  />
                </UFormField>
                <UButton
                  type="submit"
                  :label="t('front-of-house.save')"
                  loading-auto
                />
              </FieldGroup>
            </UForm>
          </div>
        </template>
        <template #tab-crew>
          <EmptyState
            v-if="!d.crewList.length"
            :title="t('front-of-house.crew-calls.no-crew.title')"
            :description="t('front-of-house.crew-calls.no-crew.description')"
            icon="i-lucide-users-round"
          />
          <RecordList
            v-else
            :label="t('front-of-house.crew-calls.tab.crew')"
          >
            <RecordListItem
              v-for="p in d.crewList"
              :key="p.accountId"
              icon="i-lucide-user"
              :name="p.name"
              :description="[t('front-of-house.crew-calls.shifts-count', { count: p.shifts }), hours(p.minutes)].join(' · ')"
            >
              <StatusBadge
                v-if="d.questions"
                :tone="p.answered ? 'success' : 'warning'"
                :label="t(p.answered ? 'front-of-house.crew-calls.has-answered' : 'front-of-house.crew-calls.not-answered')"
              />
            </RecordListItem>
          </RecordList>
        </template>
        <template #tab-shifts>
          <EmptyState
            v-if="!d.shiftList.length"
            :title="t('front-of-house.crew-calls.no-shifts.title')"
            :description="t('front-of-house.crew-calls.no-shifts.description')"
            icon="i-lucide-calendar-clock"
          />
          <RecordList
            v-else
            :label="t('front-of-house.crew-calls.tab.shifts')"
          >
            <RecordListItem
              v-for="s in d.shiftList"
              :key="s.id"
              :to="`/members/front-of-house/shifts/${encodeURIComponent(s.id)}`"
              :name="shiftName(s)"
              :description="[dates.range(s.callAt, s.endsAt, 'dateTime'), t('front-of-house.shift.places-value', { taken: s.placesTaken, places: s.places })].join(' · ')"
              :muted="s.state === 'cancelled'"
            />
          </RecordList>
        </template>
        <template #tab-perks>
          <FrontOfHouseCrewCallPerks
            v-if="perks"
            :call="d"
            :perks="perks"
          />
        </template>
      </PageRecord>
    </template>
  </DataBoundary>
</template>
