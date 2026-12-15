<!-- The door in live mode (BO-40; Matt's option B, 2026-11-17): the camera is the screen. It reads
     tickets and membership cards one after another, and each result shows at once as one large banner
     that can be read at arm's length: green admitted, amber already in or a card to look at, blue not
     paid (a reservation's own QR code: the door takes no money, so they go to the box office or the
     till), red anything that does not get in, including a ticket whose holder no longer qualifies for
     its type (such as a lapsed member), who goes to the box office to change it, unless a holder of the
     override admits them anyway with a reason (R-30). How many are in stays in view. Typing a code, finding
     someone by name and pausing the camera are the large buttons at the foot. Under the count, when
     latecomers are let in. Every result arrives fresh: the banner springs in, the phone buzzes where it
     can (one short buzz for in, two for a look, one long for no), and an admission clears itself after
     a few seconds, so the next ticket is never mistaken for the last. A paid booking's own code, such
     as the QR code from its reservation, admits a single ticket at once; for several, the screen offers
     Admit one (as each person reaches the door) and Admit all, until everyone on it is in.
     Offline (D2), the door keeps working from its copy of the door list on the device
     (useOfflineDoor): a ticket's signed code is checked here, admitted here and sent when the
     connection returns; the strip says how many admissions are waiting. The door list can be
     printed as the paper fallback. Count, beside Scan, is the door counter (BO-73); a performance
     never put on sale, with no bookings, opens there instead (HC1). -->
<script setup lang="ts">
import { useDebounceFn, useOnline } from '@vueuse/core'
import type { DoorReason } from '../../../../components/BoxOfficeDoorOverride.vue'
import { DOOR_ICONS, type DoorNotMet, type DoorRow, type DoorScan, type DoorShown, type DoorTone } from '../../../../composables/useBoxOfficeDoorWords'

interface Summary { performance: { id: string, title: string, label: string | null, startsAt: number, venue: string, latecomers: string }, tickets: number, admitted: number, unpaid: number, onSale?: boolean, canRelease?: boolean }

const RECENT = 6 // not-policy: how many past scans the screen lists
const CLEAR_MS = 4000 // not-policy: how long an admission stays up before the screen is ready again
// Ignored where the browser cannot vibrate, such as Safari on an iPhone.
const BUZZ: Record<DoorTone, number[]> = { success: [90], warning: [90, 70, 90], info: [90, 70, 90], error: [400] } // not-policy: vibration patterns
// What a ticket code, a booking reference or a desk code looks like; anything else typed is a name (D4).
const CODE = /^(?:[^.\s]+\.){3}[^.\s]+$|^[A-HJKMNP-Z2-9]{8}$|^[A-HJKMNP-Z2-9]{10}$/i // not-policy: the shapes codes.ts and tickets.ts make

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { time } = useDates()
const { money } = await useMoney()
const nameOf = useDoorName()
const online = useOnline()
const route = useRoute()
const id = computed(() => String(route.params.performance))
const base = computed(() => `/api/box-office/performances/${encodeURIComponent(id.value)}`)
// Whoever may open the till is sent there with a reservation; anyone else sends the buyer.
const { data: live } = await useNavigation('live')
const tillTo = (reference: string) => live.value?.items.some(i => i.to === '/live/till') ? `/live/till?panel=box-office&collect=${encodeURIComponent(reference)}` : undefined

const { data, status, error, refresh } = await useAPI<Summary>(() => `${base.value}/door/summary`, { key: `box-office:door:summary:${id.value}` })
if (data.value && data.value.onSale === false && !data.value.tickets && !data.value.unpaid) await navigateTo(`/live/door/${encodeURIComponent(id.value)}/count`, { replace: true })
const { describe, problem: problemShown, admittedNow, notMetShown } = useBoxOfficeDoorWords({ money, startsAt: () => data.value?.performance.startsAt })

// The door's copy on the device, and the admissions made offline waiting to be sent.
const toast = useToast()
const door = useOfflineDoor(id, {
  onSent: (results) => {
    const admitted = results.filter(r => r.result === 'admitted').reduce((n, r) => n + (r.admitted ?? 1), 0)
    const turned = results.filter(r => r.result !== 'admitted' && r.result !== 'sent').length
    toast.add({
      title: t('box-office.live-door.offline-sent', { count: admitted }),
      ...turned ? { description: t('box-office.live-door.offline-sent-problems', { count: turned }), color: 'warning' as const } : { color: 'success' as const },
    })
    void refresh()
  },
})
// Offline, the counts are the device's: the server's last word with what was admitted here since.
const counts = computed(() => (!online.value && door.summary.value) ? door.summary.value : data.value)
const context = computed(() => data.value ? [data.value.performance.title, time(data.value.performance.startsAt), data.value.performance.label].filter(Boolean).join(' · ') : undefined)

// The camera (BoxOfficeDoorCamera) runs from the moment the screen opens, until paused.
const running = ref(true)
const problem = ref<string | null>(null)

const shown = ref<DoorShown | null>(null)
const recent = ref<DoorShown[]>([])

let clearing: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(clearing))
function show(result: DoorShown) {
  shown.value = result
  recent.value = [result, ...recent.value].slice(0, RECENT)
  try {
    navigator.vibrate?.(BUZZ[result.tone])
  }
  catch {
    // A browser that refuses to vibrate still shows the result.
  }
  clearTimeout(clearing)
  if (result.tone === 'success' && !result.override) clearing = setTimeout(() => {
    if (shown.value?.at === result.at) shown.value = group.value ? groupShown(group.value) : null
  }, CLEAR_MS)
}

// A booking of several waiting to come in, after its own code was scanned: admitted one by one or all at once.
const group = ref<DoorRow | null>(null)
const groupShown = (row: DoorRow): DoorShown => ({ tone: 'info', icon: 'i-lucide-users', headline: t('box-office.live-door.result.reference'), line: `${nameOf(row)} · ${row.reference}. ${t('box-office.live-door.line.booking-waiting', { waiting: row.tickets - row.admitted, tickets: row.tickets })}`, at: Date.now(), who: `${nameOf(row)} · ${row.reference}` })
async function admitFromGroup(count: number) {
  const row = group.value
  if (!row) return
  const admitted = await admit(row, count)
  if (group.value !== row) return
  const left = { ...row, admitted: row.admitted + admitted }
  group.value = left.admitted < left.tickets && admitted ? left : null
}

// A paid booking's own code for tonight, such as its reservation's QR code: everyone on it not yet in goes in.
async function admitBooking(reference: string) {
  const rows = online.value
    ? await $api<{ rows: DoorRow[] }>(`${base.value}/door`, { query: { q: reference } }).then(r => r.rows).catch(() => [] as DoorRow[])
    : door.find(reference)
  const row = rows.find(r => r.reference.toUpperCase() === reference.toUpperCase() && !r.unpaid)
  if (!row) {
    query.value = reference
    finding.value = true
    return
  }
  group.value = null
  if (row.admitted >= row.tickets) {
    show({ tone: 'warning', icon: DOOR_ICONS.warning, headline: t('box-office.live-door.result.already_admitted'), line: t('box-office.live-door.line.booking-in', { reference: row.reference }), at: Date.now(), who: `${nameOf(row)} · ${row.reference}` })
    return
  }
  if (row.tickets - row.admitted === 1) {
    await admit(row, 1)
    return
  }
  group.value = row
  show(groupShown(row))
}

/** The rest of a booking still to come in, after one of its tickets went in: Admit one or Admit all. */
async function offerRest(reference: string) {
  const rows = await $api<{ rows: DoorRow[] }>(`${base.value}/door`, { query: { q: reference } }).then(r => r.rows).catch(() => [] as DoorRow[])
  const row = rows.find(r => r.reference.toUpperCase() === reference.toUpperCase() && !r.unpaid)
  if (row && row.admitted < row.tickets) group.value = row
}

/** Offline: checked against the device's copy of the door list, and admitted here. */
async function scanOffline(code: string) {
  if (!door.ready.value) {
    show(problemShown(t('box-office.live-door.offline')))
    return
  }
  const out = await door.check(code)
  if (out.result === 'reference' && out.reference) return admitBooking(out.reference)
  const said = describe(out)
  show({ ...said, line: `${said.line} ${t('box-office.live-door.checked-here')}` })
}

async function scan(code: string) {
  if (!code.trim()) return
  group.value = null
  if (!online.value) return scanOffline(code)
  try {
    const out = await $api<DoorScan>(`${base.value}/scan`, { method: 'POST', body: { code: code.trim() } })
    if (out.result === 'reference' && out.reference) return admitBooking(out.reference)
    // A pass with no booking that could not be booked here goes to the till with its code, where its entry is ready to book.
    show(out.result === 'pass' ? { ...describe(out), collect: code.trim() } : describe(out))
    if (out.result === 'admitted' || out.result === 'already_admitted') await door.noteIn(code)
    if (out.result === 'admitted') await refresh()
    // Admitted on a pass, with others on its booking still to come in: offered as for a booking's own code.
    if (out.result === 'admitted' && out.viaPass && out.booking && out.booking.tickets > out.booking.admitted) await offerRest(out.booking.reference)
  }
  catch (e) {
    // The connection dropped between the check and the answer: the device checks it instead.
    if (!online.value || (e as { statusCode?: number }).statusCode === undefined) return scanOffline(code)
    show(problemShown(toRefusal(e).reason))
  }
}

// "Admit anyway", with a reason from the theatre's list.
const overriding = ref(false)
async function admitAnyway(reason: DoorReason) {
  const target = shown.value?.override
  if (!target) return
  try {
    const out = await $api<DoorScan>(`${base.value}/door/override`, { method: 'POST', body: { ticketId: target.ticketId, reasonTermId: reason.id } })
    overriding.value = false
    show(out.result === 'admitted'
      ? { tone: 'success', icon: DOOR_ICONS.success, headline: t('box-office.live-door.result.admitted_by_override'), line: t('box-office.live-door.line.admitted_by_override', { type: target.ticketType, reason: reason.label }), at: Date.now() }
      : describe(out))
    await refresh()
  }
  catch (e) {
    overriding.value = false
    show(problemShown(toRefusal(e).reason))
  }
}

// One box for whatever the buyer has instead of a code the camera reads (BoxOfficeDoorFind). Bookings
// that match are listed as it is typed; one entered with nothing matching is checked as a ticket code.
const finding = ref(false)
const query = ref('')
const found = ref<DoorRow[] | null>(null)
const admitting = ref<string | null>(null)
const search = useDebounceFn(async () => {
  const q = query.value.trim()
  if (!q) {
    found.value = null
    return
  }
  if (!online.value) {
    found.value = door.find(q)
    return
  }
  try {
    found.value = (await $api<{ rows: DoorRow[] }>(`${base.value}/door`, { query: { q } })).rows
  }
  catch {
    found.value = []
  }
}, 300) // not-policy: typing pause before searching
watch(query, () => { void search() })
async function submitQuery() {
  const code = query.value.trim()
  if (!code) return
  await search()
  // A name with nobody found stays a search: only something shaped like a code is checked as one.
  if (found.value?.length || !CODE.test(code)) return
  query.value = ''
  found.value = null
  finding.value = false
  await scan(code)
}

const { releaseUnpaid } = useReleaseUnpaid(() => `${base.value}/door`, async () => {
  await refresh()
  if (found.value) await search()
})

async function admit(row: DoorRow, count: number): Promise<number> {
  const who = `${nameOf(row)} · ${row.reference}`
  if (!online.value) {
    const admitted = door.admit(row.id, count)
    show(admittedNow(admitted, `${t('box-office.door.admitted-now', { count: admitted })} ${t('box-office.live-door.checked-here')}`, who))
    await search()
    return admitted
  }
  admitting.value = row.id
  try {
    const { admitted, notMet } = await $api<{ admitted: number, notMet: DoorNotMet[] }>(`${base.value}/door/admit`, { method: 'POST', body: { orderId: row.id, count } })
    door.noteAdmitted(row.id, admitted)
    show(notMet[0] ? notMetShown(notMet, admitted, who) : admittedNow(admitted, t('box-office.door.admitted-now', { count: admitted }), who))
    await refresh()
    await search()
    return admitted
  }
  catch (e) {
    show(problemShown(toRefusal(e).reason))
    return 0
  }
  finally {
    admitting.value = null
  }
}
</script>

<template>
  <div class="flex min-h-full flex-1 flex-col">
    <PageLive
      :title="t('box-office.live-door.title')"
      :context="context"
      back="/live/door"
    >
      <DataBoundary
        :data="data"
        :status="status"
        :error="error"
        @retry="refresh()"
      >
        <template #default="{ data: d }">
          <div class="flex flex-1 flex-col gap-3 lg:flex-row">
            <div class="flex flex-1 flex-col gap-3">
              <BoxOfficeDoorModes
                :performance-id="id"
                mode="scan"
              />
              <p class="flex flex-wrap items-baseline gap-x-2">
                <span class="whitespace-nowrap text-3xl font-bold">{{ t('box-office.live-door.count', { admitted: (counts ?? d).admitted, tickets: (counts ?? d).tickets + (counts ?? d).unpaid }) }}</span>
                <span class="text-muted">{{ t('box-office.live-door.to-come', { count: (counts ?? d).tickets + (counts ?? d).unpaid - (counts ?? d).admitted }) }}<template v-if="(counts ?? d).unpaid"> · {{ t('box-office.live-door.unpaid', { count: (counts ?? d).unpaid }) }}</template></span>
              </p>
              <LatecomersNote
                v-if="d.performance.latecomers"
                :rule="d.performance.latecomers"
                staff
              />
              <BoxOfficeDoorCamera
                v-model:problem="problem"
                :shown="shown"
                :running="running"
                @code="scan"
              />
              <div
                v-if="group"
                class="grid gap-3"
                :class="group.tickets - group.admitted > 1 ? 'grid-cols-2' : 'grid-cols-1'"
              >
                <UButton
                  icon="i-lucide-user-check"
                  color="neutral"
                  variant="outline"
                  size="xl"
                  block
                  loading-auto
                  :disabled="admitting === group.id"
                  :label="t('box-office.door.admit-one')"
                  :aria-label="t('box-office.door.admit-one-of', { reference: group.reference })"
                  @click="admitFromGroup(1)"
                />
                <UButton
                  v-if="group.tickets - group.admitted > 1"
                  icon="i-lucide-users"
                  size="xl"
                  block
                  loading-auto
                  :disabled="admitting === group.id"
                  :label="t('box-office.door.admit-all', { count: group.tickets - group.admitted })"
                  :aria-label="t('box-office.door.admit-all-of', { count: group.tickets - group.admitted, reference: group.reference })"
                  @click="admitFromGroup(group.tickets - group.admitted)"
                />
              </div>
              <UButton
                v-if="shown?.collect && tillTo(shown.collect)"
                icon="i-lucide-hand-coins"
                color="neutral"
                variant="outline"
                size="xl"
                block
                :to="tillTo(shown.collect)"
                :label="t('box-office.live-door.send-to-till')"
              />
              <UButton
                v-if="shown?.override"
                icon="i-lucide-shield-check"
                color="neutral"
                variant="outline"
                size="xl"
                block
                :label="t('box-office.live-door.override.button')"
                @click="overriding = true"
              />
            </div>
            <BoxOfficeDoorRecent
              v-if="recent.length"
              :recent="recent"
            />
          </div>
        </template>
      </DataBoundary>

      <template #footer>
        <div
          class="mx-auto grid max-w-4xl gap-3"
          :class="problem ? 'grid-cols-1' : 'grid-cols-[repeat(2,minmax(0,1fr))]'"
        >
          <UButton
            icon="i-lucide-search"
            color="neutral"
            variant="outline"
            size="xl"
            class="min-w-0 flex-col justify-center gap-1 text-sm sm:flex-row sm:gap-2 sm:text-base"
            :ui="{ label: 'whitespace-normal! text-center' }"
            :label="t('box-office.live-door.find')"
            @click="finding = true"
          />
          <!-- With no camera there is nothing to pause. -->
          <UButton
            v-if="!problem"
            :icon="running ? 'i-lucide-pause' : 'i-lucide-play'"
            color="neutral"
            variant="outline"
            size="xl"
            class="min-w-0 flex-col justify-center gap-1 text-sm sm:flex-row sm:gap-2 sm:text-base"
            :ui="{ label: 'whitespace-normal! text-center' }"
            :label="running ? t('box-office.live-door.pause') : t('box-office.live-door.resume')"
            @click="running = !running"
          />
        </div>
      </template>
    </PageLive>

    <BoxOfficeDoorOverride
      v-model:open="overriding"
      :override="shown?.override"
      :admit="admitAnyway"
    />

    <BoxOfficeDoorFind
      v-model:open="finding"
      v-model:query="query"
      :performance-id="id"
      :found="found"
      :online="online"
      :copy-from="door.madeAt.value"
      :admitting="admitting"
      :can-release="!!data?.canRelease && online && !!(counts ?? data)?.unpaid"
      :till-to="tillTo"
      :submit="submitQuery"
      :admit="admit"
      :release="releaseUnpaid"
    />
  </div>
</template>
