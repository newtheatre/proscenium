<!-- The tonight board (Front of house specification, part 5, "Live mode"; FH-19 to FH-23): the
     performance, time to curtain and the next timing as one large button; then People, Checklists,
     and Figures; at the foot, reporting an incident and the emergency card. Someone leading
     also sees who is coming needing help, can correct a timing, and after curtain down "Extend
     tonight" and the night report. It reads again every half minute. -->
<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core'
import type { BoardChecklist } from '../../../../components/FrontOfHouseBoardChecklists.vue'
import type { BoardFigure } from '../../../../components/FrontOfHouseBoardFigures.vue'
import type { BoardNeed } from '../../../../components/FrontOfHouseBoardNeeds.vue'

interface Person { assignmentId: string, name: string, state: string, checkedInAt: number | null, notArrived: boolean }
interface Board {
  performance: { id: string, title: string, startsAt: number, endsAt: number, venueId: string, venueName: string, spaceName: string }
  windowClosesAt: number | null
  shifts: { id: string, dutyName: string, isLead: boolean, callAt: number, places: number, people: Person[] }[]
  timings: { kind: string, at: number }[]
  checklists: BoardChecklist[]
  figures: BoardFigure[]
  mine: string | null
  openIncidents: number | null
  needs: BoardNeed[] | null
  can: { lead: boolean, checklists: boolean, report: boolean, incident: boolean, emergency: boolean }
}

const KINDS = ['house_open', 'curtain_up', 'interval_start', 'interval_end', 'curtain_down', 'house_clear'] as const
const REFRESH = 30_000 // not-policy: how often the board reads again

const { t } = useT()
const write = useAct()
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const toast = useToast()
const undo = useUndo()
const { time } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.performance))
const base = computed(() => `/api/front-of-house/performances/${encodeURIComponent(id.value)}`)
const { data, status, error, refresh } = await useAPI<Board>(() => `${base.value}/tonight`, { key: `front-of-house:board:${id.value}` })
useIntervalFn(() => { void refresh() }, REFRESH)
// The emergency card is kept on the device from here, before anyone needs it in a hurry.
const { fetchAhead } = useKeptCards()
onMounted(() => { if (data.value?.can.emergency) void fetchAhead() })

const now = ref(Date.now())
useIntervalFn(() => { now.value = Date.now() }, 15_000) // not-policy: how often the countdown moves
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const busy = ref(false)

const recorded = (kind: string) => data.value?.timings.find(x => x.kind === kind)
// The next moment not yet recorded. A show with no interval goes from curtain up to curtain down.
const next = computed(() => KINDS.find(k => !recorded(k)) ?? null)
const alsoNext = computed(() => next.value === 'interval_start' ? 'curtain_down' : null)
const toCurtain = computed(() => {
  const d = data.value
  if (!d || recorded('curtain_up')) return null
  const minutes = Math.round((d.performance.startsAt - now.value) / 60_000) // not-policy: milliseconds to minutes
  return minutes > 0 ? t('front-of-house.live.to-curtain', { count: minutes }) : t('front-of-house.live.curtain-due')
})
const people = computed(() => {
  const all = (data.value?.shifts ?? []).flatMap(s => s.people)
  return { arrived: all.filter(p => p.state === 'checked_in').length, expected: all.length, missing: all.filter(p => p.notArrived).length }
})

async function act(run: () => Promise<unknown>, done: string, reverse?: () => Promise<unknown>) {
  refusal.value = null
  busy.value = true
  try {
    await run()
    if (reverse) {
      undo.offer(done, async () => {
        await reverse()
        await refresh()
      })
    }
    else toast.add({ title: done, color: 'success' })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    busy.value = false
  }
}
const MINUTE = 60_000 // not-policy: unit conversion
// When a moment is usually recorded, to ask before one far from it (NI-2). House open is half an hour
// before curtain up, and the house is clear a quarter of an hour after curtain down.
const FAR = 20 * MINUTE // not-policy: how far from the usual time a tap is questioned
function usual(kind: string): number | null {
  const p = data.value?.performance
  if (!p) return null
  if (kind === 'house_open') return p.startsAt - 30 * MINUTE // not-policy: the usual call
  if (kind === 'curtain_up') return p.startsAt
  if (kind === 'curtain_down') return p.endsAt
  if (kind === 'house_clear') return p.endsAt + 15 * MINUTE // not-policy: the usual clear
  return null
}
const preShowOpen = computed(() => (data.value?.checklists ?? []).filter(c => c.moment === 'pre-show' && !c.state.startsWith('complete')))
async function record(kind: string) {
  const at = Date.now()
  // Opening with a checklist for before the show not finished: warn, as the setting promises (NI-1).
  if (kind === 'house_open' && preShowOpen.value.length) {
    const done = preShowOpen.value.reduce((n, c) => n + c.entered, 0)
    const total = preShowOpen.value.reduce((n, c) => n + c.required, 0)
    if (!(await confirm({ verb: t('front-of-house.live.open-verb'), thing: t('front-of-house.live.the-house'), consequence: t('front-of-house.live.open-checklists', { done, total, names: preShowOpen.value.map(c => c.name).join(', ') }), button: t('front-of-house.live.open-anyway') }))) return
  }
  const expected = usual(kind)
  const previous = data.value?.timings.reduce<number | null>((m, x) => (m === null || x.at > m ? x.at : m), null) ?? null
  const far = expected !== null && Math.abs(at - expected) > FAR
  const soon = previous !== null && at - previous < MINUTE
  if ((far || soon) && !(await confirm({
    verb: t('front-of-house.live.record-verb'),
    thing: t(`front-of-house.live.timing-thing.${kind}`),
    consequence: soon ? t('front-of-house.live.record-soon') : t('front-of-house.live.record-far', { usual: time(expected!), now: time(at) }),
    button: t(`front-of-house.live.record.${kind}`),
  }))) return
  await act(
    () => write(`${base.value}/timings`, { method: 'POST', body: { kind } }),
    t('front-of-house.live.recorded', { timing: t(`front-of-house.timings.${kind}`) }),
    () => write(`${base.value}/timings/${kind}`, { method: 'DELETE', body: {} }),
  )
}
// The lead corrects a timing already recorded, or takes it back (NI-2).
const editingTimings = ref(false)
const checkIn = () => act(() => write(`/api/front-of-house/assignments/${encodeURIComponent(data.value!.mine!)}/check-in`, { method: 'POST', body: {} }), t('front-of-house.live.checked-in'))
async function extend() {
  if (!(await confirm({ verb: t('front-of-house.live.extend-verb'), thing: t('front-of-house.live.tonight'), consequence: t('front-of-house.live.extend-consequence'), button: t('front-of-house.live.extend') }))) return
  await act(() => write(`${base.value}/extend`, { method: 'POST', body: {} }), t('front-of-house.live.extended'))
}
const mineIn = computed(() => {
  const d = data.value
  return d?.mine ? d.shifts.flatMap(s => s.people).find(p => p.assignmentId === d.mine)?.state === 'checked_in' : false
})
// "I'm here" is the one solid button until it is pressed; the next timing waits behind it.
const arriveFirst = computed(() => !!data.value?.mine && !mineIn.value)
// The space only when it says more than the venue (NI-6).
const context = computed(() => {
  const p = data.value?.performance
  if (!p) return undefined
  return [p.title, time(p.startsAt), p.venueName, p.spaceName !== p.venueName ? p.spaceName : null].filter(Boolean).join(' · ')
})
</script>

<template>
  <PageLive
    :title="t('front-of-house.live.board')"
    :context="context"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <div class="mx-auto max-w-4xl space-y-6">
          <RefusalNotice
            v-if="refusal"
            :refusal="refusal"
          />

          <div class="space-y-3">
            <p
              v-if="toCurtain"
              class="text-2xl font-semibold text-highlighted"
            >
              {{ toCurtain }}
            </p>
            <UButton
              v-if="arriveFirst"
              icon="i-lucide-hand"
              size="xl"
              block
              :loading="busy"
              :label="t('front-of-house.live.im-here')"
              class="min-h-16 text-lg"
              @click="checkIn"
            />
            <template v-if="d.can.lead && next">
              <UButton
                icon="i-lucide-clock"
                :variant="arriveFirst ? 'soft' : 'solid'"
                size="xl"
                block
                :loading="busy"
                :label="t(`front-of-house.live.record.${next}`)"
                class="min-h-16 text-lg"
                @click="record(next)"
              />
              <UButton
                v-if="alsoNext"
                color="neutral"
                variant="outline"
                size="xl"
                block
                :label="t('front-of-house.live.no-interval')"
                @click="record(alsoNext)"
              />
            </template>
            <div
              v-if="d.timings.length"
              class="flex flex-wrap items-center gap-x-3 gap-y-1"
            >
              <p class="text-sm text-muted">
                {{ d.timings.map(x => `${t(`front-of-house.timings.${x.kind}`)} ${time(x.at)}`).join(' · ') }}
              </p>
              <UButton
                v-if="d.can.lead"
                color="neutral"
                variant="link"
                icon="i-lucide-pencil"
                :label="t('front-of-house.live.edit-timings')"
                @click="editingTimings = true"
              />
            </div>
            <UButton
              v-if="d.can.lead && recorded('curtain_down')"
              icon="i-lucide-clock-plus"
              color="neutral"
              variant="outline"
              size="xl"
              block
              :label="t('front-of-house.live.extend')"
              @click="extend"
            />
          </div>

          <FrontOfHouseBoardNeeds
            v-if="d.needs"
            :needs="d.needs"
          />

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <UButton
              :to="`/live/front-of-house/${encodeURIComponent(d.performance.id)}/people`"
              icon="i-lucide-users"
              color="neutral"
              variant="outline"
              size="xl"
              block
              class="min-h-24 justify-start"
            >
              <span class="flex flex-col text-start">
                <span class="text-lg font-semibold">{{ t('front-of-house.live.people') }}</span>
                <span>{{ t('front-of-house.live.arrived-of', { arrived: people.arrived, expected: people.expected }) }}</span>
                <span
                  v-if="people.missing"
                  class="text-warning"
                >{{ t('front-of-house.live.not-arrived', { count: people.missing }) }}</span>
              </span>
            </UButton>
            <UButton
              v-if="d.can.report"
              :to="`/live/front-of-house/${encodeURIComponent(d.performance.id)}/report`"
              icon="i-lucide-notebook-pen"
              color="neutral"
              variant="outline"
              size="xl"
              block
              class="min-h-24 justify-start"
            >
              <span class="flex flex-col text-start">
                <span class="text-lg font-semibold">{{ t('front-of-house.live.night-report') }}</span>
                <span>{{ t('front-of-house.live.night-report-hint') }}</span>
              </span>
            </UButton>
          </div>

          <FrontOfHouseBoardChecklists
            v-if="d.checklists.length"
            :performance-id="d.performance.id"
            :checklists="d.checklists"
          />

          <FrontOfHouseBoardFigures
            v-if="d.figures.length"
            :figures="d.figures"
          />
        </div>
      </template>
    </DataBoundary>

    <template
      v-if="data"
      #footer
    >
      <div class="mx-auto flex max-w-4xl gap-3">
        <UButton
          v-if="data.can.incident"
          :to="`/live/front-of-house/incident?performance=${encodeURIComponent(data.performance.id)}`"
          icon="i-lucide-shield-alert"
          color="warning"
          size="xl"
          class="min-w-0 flex-1 justify-center"
          :ui="{ leadingIcon: 'max-sm:hidden' }"
          :label="t('front-of-house.live.report-incident')"
        />
        <UButton
          v-if="data.can.emergency"
          :to="`/live/front-of-house/emergency/${encodeURIComponent(data.performance.venueId)}?performance=${encodeURIComponent(data.performance.id)}`"
          icon="i-lucide-siren"
          color="error"
          variant="outline"
          size="xl"
          class="min-w-0 flex-1 justify-center"
          :ui="{ leadingIcon: 'max-sm:hidden' }"
          :label="t('front-of-house.live.emergency-card')"
        />
      </div>
    </template>

    <FrontOfHouseTimingsDialog
      v-if="data"
      v-model:open="editingTimings"
      :timings="data.timings"
      :base="base"
      @changed="refresh()"
    />
  </PageLive>
</template>
