<!-- One night's sales set-up (Box office specification, part 6, "Performance set-up"; BO-01, BO-04).
     A run's tickets are set up on its production's Tickets tab; this page holds only what is this
     night's own (Matt, 21 Nov 2026): whether it is on sale, what is still missing, when it sells and
     its limits, each showing the theatre's value until given its own, and one card for where this
     night differs from the run: its seats, its prices and its wheelchair spaces. One Save at the
     foot saves whatever changed, with one Undo. -->
<script setup lang="ts">
import type { ComingPrice } from '../../../../../components/BoxOfficeComingPrices.vue'
import type { NightLimits, NightWindow } from '../../../../../components/BoxOfficeNightWindow.vue'

// The Wheelchair space and the Access ticket take the lowest price the buyer can have, so neither is priced here.
const ACCESS_TYPES = ['box-office.wheelchair', 'box-office.access']
definePageMeta({ layout: 'console' })

interface Band { id: string, name: string, kind: string, sort: number }
interface Pool { bandId: string, capacity: number, claimed: number }
interface TicketType { id: string, name: string, kind: string, active: boolean, available?: boolean, managedBy?: string | null }
interface PriceLayer { bandId: string, ticketTypeId: string, production: number | null, own: { amountMinor: number | null } | null }
interface ScheduledPrice extends ComingPrice { performanceId: string | null, inherits: boolean }
interface Setup {
  sales: ({ state: SaleState, onSaleAt: number | null, offSaleAt: number | null } & NightLimits) | null
  houseCapacity: number | null
  pools: Pool[]
  priceLayers: PriceLayer[]
  scheduledPrices: ScheduledPrice[]
  checklist: { code: string, done: boolean }[]
  performance: { id: string, productionId: string, productionState: string, title: string, label: string | null, startsAt: number, state: string }
  bands: Band[]
  run: { seats: Record<string, number>, ownSeats: boolean }
  defaults: NightLimits
}

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const toast = useToast()
const { offer } = useUndo()
const { dateTime } = useDates()
const { money } = await useMoney()
const route = useRoute()
const id = computed(() => String(route.params.id))

const { data, status, error, refresh } = await useAPI<Setup>(() => `/api/box-office/performances/${encodeURIComponent(id.value)}/sales`, { key: `box-office:setup:${id.value}` })
const { data: types } = await useAPI<{ ticketTypes: TicketType[] }>('/api/box-office/ticket-types', { key: 'box-office:ticket-types', default: () => ({ ticketTypes: [] }) })
// Complimentary tickets are issued by approving a request, never priced; a type whose module is off is
// not sold; a Wheelchair space costs the lowest price the buyer can have, so it is not priced here.
const activeTypes = computed(() => (types.value?.ticketTypes ?? []).filter(type => type.active && type.available !== false && type.kind !== 'complimentary' && !ACCESS_TYPES.includes(type.managedBy ?? '')))

const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const base = computed(() => `/api/box-office/performances/${encodeURIComponent(id.value)}/sales`)
const runUrl = computed(() => `/console/box-office/performances/run/${encodeURIComponent(data.value?.performance.productionId ?? '')}`)
const pricesUrl = computed(() => `/api/box-office/productions/${encodeURIComponent(data.value?.performance.productionId ?? '')}/prices`)
// Does one act at once, then says so, with an Undo that does its reverse where there is one.
async function act(run: () => Promise<unknown>, done: string, undo?: () => Promise<unknown>): Promise<boolean> {
  refusal.value = null
  try {
    await run()
    await refresh()
    offer(done, undo && (async () => {
      await undo()
      await refresh()
    }))
    return true
  }
  catch (e) {
    refusal.value = toRefusal(e)
    return false
  }
}

// What the one Save holds: when it sells and its limits, this night's seats, and this night's prices.
const WINDOW = ['onSaleAt', 'offSaleAt', 'maxPerOrder', 'holdMinutes', 'releaseMinutes'] as const
const windowForm = ref<NightWindow>({ onSaleAt: null, offSaleAt: null, maxPerOrder: null, holdMinutes: null, releaseMinutes: null })
const savedWindow = (d: Setup): NightWindow => ({ onSaleAt: d.sales?.onSaleAt ?? null, offSaleAt: d.sales?.offSaleAt ?? null, maxPerOrder: d.sales?.maxPerOrder ?? null, holdMinutes: d.sales?.holdMinutes ?? null, releaseMinutes: d.sales?.releaseMinutes ?? null })
const capacity = ref<Record<string, number>>({})
const savedSeats = (d: Setup, bandId: string) => d.pools.find(p => p.bandId === bandId)?.capacity ?? 0
// One amount for each section and ticket type, in the minor unit; null is not sold.
const prices = ref<Record<string, number | null>>({})
// Prices being handed back to the run: saved as following it again, not as an amount of their own.
const handingBack = ref(new Set<string>())
const cell = (bandId: string, typeId: string) => `${bandId} ${typeId}`
function layer(bandId: string, typeId: string): PriceLayer {
  return data.value?.priceLayers.find(l => l.bandId === bandId && l.ticketTypeId === typeId) ?? { bandId, ticketTypeId: typeId, production: null, own: null }
}
// What a box starts at: this night's own price, or else the run's.
const shown = (l: PriceLayer): number | null => l.own ? l.own.amountMinor : l.production
function seed() {
  const d = data.value
  if (!d) return
  windowForm.value = savedWindow(d)
  capacity.value = Object.fromEntries(d.bands.map(b => [b.id, savedSeats(d, b.id)]))
  prices.value = Object.fromEntries(d.bands.flatMap(b => activeTypes.value.map(type => [cell(b.id, type.id), shown(layer(b.id, type.id))])))
  handingBack.value = new Set()
}
watch([data, activeTypes], seed, { immediate: true })
// When a change of price takes effect: now, or from a moment set ahead.
const takes = ref<'now' | 'later'>('now')
const from = ref<number | null>(null)

const sectioned = computed(() => (data.value?.bands.length ?? 0) > 1)
const taken = computed(() => Object.fromEntries((data.value?.pools ?? []).map(p => [p.bandId, p.claimed])))
function priceHelp(bandId: string, typeId: string): string {
  const l = layer(bandId, typeId)
  if (handingBack.value.has(cell(bandId, typeId)) || !l.own) return l.production === null ? t('box-office.setup.prices.inherited-none') : t('box-office.setup.prices.inherited')
  return l.production === null ? t('box-office.setup.prices.own-none') : t('box-office.setup.prices.own', { amount: money(l.production) })
}
function handBack(bandId: string, typeId: string) {
  handingBack.value.add(cell(bandId, typeId))
  prices.value[cell(bandId, typeId)] = layer(bandId, typeId).production
}

// What has changed and not been saved, part by part.
const seatsChanged = computed(() => !!data.value && data.value.bands.some(b => (capacity.value[b.id] ?? 0) !== savedSeats(data.value!, b.id)))
const windowChanged = computed(() => !!data.value && WINDOW.some(k => (windowForm.value[k] ?? null) !== savedWindow(data.value!)[k]))
const priceRows = computed(() => (data.value?.bands ?? []).flatMap(b => activeTypes.value.map((type) => {
  const key = cell(b.id, type.id)
  const l = layer(b.id, type.id)
  const row = { bandId: b.id, ticketTypeId: type.id, performanceId: id.value }
  if (handingBack.value.has(key)) return l.own ? { ...row, amountMinor: null, inherit: true } : null
  return (prices.value[key] ?? null) !== shown(l) ? { ...row, amountMinor: prices.value[key] ?? null } : null
})).filter(r => r !== null))
const layout = useTemplateRef<{ dirty: boolean, own: boolean, commit: () => Promise<(() => Promise<void>) | null> }>('layout')
const dirty = computed(() => seatsChanged.value || windowChanged.value || priceRows.value.length > 0 || !!layout.value?.dirty)

// The one Save: each part that changed is saved in turn, and one Undo puts every one of them back.
const nightSetUpForm = useFormRef('nightSetUpForm')
async function save(confirmOverVenue = false): Promise<void> {
  const d = data.value
  if (!d) return
  if (!dirty.value) {
    toast.add({ title: t('box-office.setup.unchanged'), color: 'neutral' })
    return
  }
  refusal.value = null
  const undo: (() => Promise<unknown>)[] = []
  let message = t('box-office.setup.saved')
  try {
    if (seatsChanged.value || windowChanged.value) {
      const seats = seatsChanged.value
      const pools = d.bands.map(b => ({ bandId: b.id, capacity: capacity.value[b.id] ?? 0 }))
      const before = { ...(seats ? { pools: d.bands.map(b => ({ bandId: b.id, capacity: savedSeats(d, b.id) })) } : {}), ...(windowChanged.value ? savedWindow(d) : {}) }
      await $api(base.value, { method: 'PUT', body: { ...(seats ? { pools } : {}), ...(windowChanged.value ? windowForm.value : {}), confirmOverVenue } })
      // Putting the old numbers back was allowed before, so it needs no second confirming.
      undo.push(() => $api(base.value, { method: 'PUT', body: { ...before, confirmOverVenue: true } }))
    }
    const rows = priceRows.value
    if (rows.length) {
      const at = takes.value === 'later' ? from.value : null
      await $api(pricesUrl.value, { method: 'POST', body: { prices: rows, ...(at !== null ? { from: at } : {}) } })
      // A change made now goes back to what each box held; one set for later is cancelled instead.
      const before = rows.map((r) => {
        const own = layer(r.bandId, r.ticketTypeId).own
        return own ? { bandId: r.bandId, ticketTypeId: r.ticketTypeId, performanceId: r.performanceId, amountMinor: own.amountMinor } : { bandId: r.bandId, ticketTypeId: r.ticketTypeId, performanceId: r.performanceId, amountMinor: null, inherit: true }
      })
      undo.push(at !== null
        ? () => Promise.all(rows.map(r => $api(`${pricesUrl.value}/cancel-scheduled`, { method: 'POST', body: { bandId: r.bandId, ticketTypeId: r.ticketTypeId, performanceId: r.performanceId, from: at } })))
        : () => $api(pricesUrl.value, { method: 'POST', body: { prices: before } }))
      if (at !== null) message = t('box-office.setup.saved-later', { when: dateTime(at) })
      takes.value = 'now'
      from.value = null
    }
    const back = await layout.value?.commit()
    if (back) undo.push(back)
  }
  catch (e) {
    const r = toRefusal(e)
    // Selling above the space is asked about once; the seats are the first part saved, so nothing is half done.
    if (r?.code === 'box-office.capacity.confirm-over-venue' && !undo.length && await confirm({ verb: t('box-office.setup.capacity.over-verb'), thing: t('box-office.setup.capacity.over-thing'), consequence: r.reason, button: t('box-office.setup.capacity.over-button') })) return save(true)
    refusal.value = r
    if (undo.length) message = t('box-office.setup.saved-part')
  }
  if (!undo.length) return
  // After a part was refused, what was typed for it stays in its boxes rather than being lost.
  const typed = refusal.value ? { window: { ...windowForm.value }, capacity: { ...capacity.value }, prices: { ...prices.value }, back: new Set(handingBack.value) } : null
  await refresh()
  // The boxes are filled again from what was read, a tick later; the typed values go back after that.
  await nextTick()
  if (typed) {
    windowForm.value = typed.window
    capacity.value = typed.capacity
    prices.value = typed.prices
    handingBack.value = typed.back
  }
  offer(message, async () => {
    for (const step of undo.reverse()) await step()
    await refresh()
  })
}

// This night's own price changes still to come; the run's are on its Tickets tab.
const coming = computed(() => (data.value?.scheduledPrices ?? []).filter(s => s.performanceId !== null))
const runComing = computed(() => (data.value?.scheduledPrices ?? []).filter(s => s.performanceId === null).length)
async function cancelScheduled(change: ComingPrice) {
  const s = change as ScheduledPrice
  // Undo sets the same change for the same moment again.
  const again = { bandId: s.bandId, ticketTypeId: s.ticketTypeId, performanceId: s.performanceId, amountMinor: s.inherits ? null : s.amountMinor, ...(s.inherits ? { inherit: true } : {}) }
  await act(() => $api(`${pricesUrl.value}/cancel-scheduled`, { method: 'POST', body: { bandId: s.bandId, ticketTypeId: s.ticketTypeId, performanceId: s.performanceId, from: s.from } }), t('box-office.setup.prices.coming.cancelled'),
    () => $api(pricesUrl.value, { method: 'POST', body: { prices: [again], from: s.from } }))
}

// Opening and pausing undo each other. Opening for the first time has no Undo: a draft cannot be
// put back, only paused.
const opening = () => $api(`${base.value}/open`, { method: 'POST', body: {} })
const pausing = () => $api(`${base.value}/pause`, { method: 'POST', body: {} })
async function open() {
  await act(opening, t('box-office.setup.opened'), data.value?.sales?.state === 'paused' ? pausing : undefined)
}
async function pause() {
  await act(pausing, t('box-office.setup.paused'), opening)
}

// Seats and prices are the run's, set on its Tickets tab; a missing way to pay is fixed under Payments.
const checks = computed(() => (data.value?.checklist ?? []).map(c => ({ id: c.code, done: c.done, sentence: t(`box-office.setup.check.${c.code}`), link: c.code === 'payment' ? '/admin/modules/payments/providers' : c.code === 'capacity' || c.code === 'prices' ? runUrl.value : undefined })))
const trail = computed(() => [{ label: t('box-office.navigation.performances.label'), to: '/console/box-office/performances' }, ...(data.value ? [{ label: data.value.performance.title, to: runUrl.value }] : [])])
// Once a performance has gone on sale and nothing is missing, the checklist folds to one line.
const folded = computed(() => !!data.value?.sales && data.value.sales.state !== 'draft' && checks.value.every(c => c.done))

// Where this night differs, in a line, and the card open when it does.
const ownPrices = computed(() => (data.value?.priceLayers ?? []).filter(l => l.own).length)
const differs = computed(() => [
  data.value?.run.ownSeats ? t('box-office.setup.own.seats') : null,
  ownPrices.value ? t('box-office.setup.own.prices', { count: ownPrices.value }) : null,
  layout.value?.own ? t('box-office.setup.own.wheelchair') : null,
].filter(Boolean).join(', '))
const ownOpen = ref(route.hash === '#own' || !!data.value?.run.ownSeats || ownPrices.value > 0)
const ownId = useId()

// Leaving with anything changed but not saved asks once.
onBeforeRouteLeave(async () => {
  if (!dirty.value) return true
  return confirm({ verb: t('core.form.leave'), thing: t('core.form.leave-thing'), consequence: t('core.form.leave-consequence') })
})
function beforeUnload(event: BeforeUnloadEvent) {
  if (dirty.value) event.preventDefault()
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageFrame
        :title="t('box-office.setup.title', { title: d.performance.title, when: dateTime(d.performance.startsAt) })"
        :trail="trail"
        long-title
      >
        <template #status>
          <StatusBadge v-bind="saleStateBadge(d.sales?.state ?? null, d.pools.reduce((sum, p) => sum + p.capacity, 0), t)" />
        </template>
        <template #primary>
          <UButton
            v-if="d.sales?.state === 'on_sale'"
            :label="t('box-office.setup.pause.button')"
            color="neutral"
            variant="outline"
            loading-auto
            @click="pause"
          />
          <UButton
            v-else
            :label="t('box-office.setup.open')"
            icon="i-lucide-play"
            :disabled="checks.some(c => !c.done)"
            loading-auto
            @click="open"
          />
        </template>
        <template #footer>
          <!-- The note comes first: the bar is set to its end, so Save never moves when the note appears. -->
          <p
            v-if="dirty"
            class="self-center text-sm text-muted"
          >
            {{ t('box-office.setup.unsaved') }}
          </p>
          <UButton
            type="submit"
            form="night-set-up"
            :loading="nightSetUpForm?.loading"
            :label="t('box-office.setup.save')"
          />
        </template>

        <UForm
          id="night-set-up"
          ref="nightSetUpForm"
          class="space-y-8"
          :state="windowForm"
          :validate="() => needs({ from: takes === 'later' && priceRows.length ? from : true })"
          novalidate
          @submit="save()"
        >
          <RefusalNotice :refusal="refusal" />
          <BoxOfficeNightChecks
            :performance="d.performance"
            :run-url="runUrl"
            :sold="!!d.sales && d.sales.state !== 'draft'"
            :folded="folded"
            :checks="checks"
          />

          <BoxOfficeNightWindow
            v-model="windowForm"
            :defaults="d.defaults"
          />

          <BoxOfficeWheelchairStanding
            :performance-id="d.performance.id"
            @changed="refresh()"
          />

          <BoxOfficeStaffHolds
            :performance-id="d.performance.id"
            @changed="refresh()"
          />

          <BoxOfficeWaitingQueue
            :performance-id="d.performance.id"
            :bands="d.bands"
          />

          <PageSection
            id="own"
            :title="t('box-office.setup.own.title')"
            :description="t('box-office.setup.own.description')"
          >
            <template #actions>
              <UButton
                color="neutral"
                variant="outline"
                size="sm"
                :trailing-icon="ownOpen ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
                :label="t(ownOpen ? 'box-office.setup.own.hide' : 'box-office.setup.own.show')"
                :aria-expanded="ownOpen"
                :aria-controls="ownId"
                @click="ownOpen = !ownOpen"
              />
            </template>
            <p class="text-sm">
              {{ differs ? t('box-office.setup.own.differs', { what: differs }) : t('box-office.setup.own.follows') }}
            </p>
            <div
              v-show="ownOpen"
              :id="ownId"
              class="space-y-6"
            >
              <BoxOfficeNightSeats
                v-model="capacity"
                :bands="d.bands"
                :taken="taken"
                :run-seats="d.run.seats"
                :house-capacity="d.houseCapacity"
                :sectioned="sectioned"
                :run-url="runUrl"
              />

              <FieldGroup
                v-if="d.bands.length"
                :title="t('box-office.setup.prices.title')"
                :description="t('box-office.setup.own.prices-description')"
              >
                <p
                  v-if="!activeTypes.length"
                  class="text-sm text-muted"
                >
                  {{ t('box-office.setup.prices.no-types') }}
                  <ULink to="/admin/modules/box-office/ticket-types">
                    {{ t('box-office.navigation.ticket-types.label') }}
                  </ULink>
                </p>
                <template v-else>
                  <BoxOfficePriceGrid
                    v-model="prices"
                    :sections="d.bands"
                    :types="activeTypes"
                    :sectioned="sectioned"
                    :help="priceHelp"
                    @typed="(bandId, typeId) => handingBack.delete(cell(bandId, typeId))"
                  >
                    <template #after="{ bandId, typeId }">
                      <UButton
                        v-if="layer(bandId, typeId).own && !handingBack.has(cell(bandId, typeId))"
                        color="neutral"
                        variant="link"
                        icon="i-lucide-undo-2"
                        :label="t('box-office.setup.prices.revert')"
                        @click="handBack(bandId, typeId)"
                      />
                    </template>
                  </BoxOfficePriceGrid>
                  <BoxOfficePriceWhen
                    v-if="priceRows.length"
                    v-model:takes="takes"
                    v-model:from="from"
                  />
                </template>
                <div
                  v-if="coming.length"
                  class="space-y-2"
                >
                  <h4 class="text-sm font-medium">
                    {{ t('box-office.setup.prices.coming.title') }}
                  </h4>
                  <BoxOfficeComingPrices
                    :coming="coming"
                    :sectioned="sectioned"
                    :sections="d.bands"
                    :types="types?.ticketTypes ?? []"
                    :cancel="cancelScheduled"
                  />
                </div>
                <p
                  v-if="runComing"
                  class="text-sm text-muted"
                >
                  {{ t('box-office.setup.own.run-coming', { count: runComing }) }}
                  <ULink :to="runUrl">
                    {{ t('box-office.setup.run-link') }}
                  </ULink>
                </p>
              </FieldGroup>

              <BoxOfficeSeatingLayout
                ref="layout"
                :performance-id="d.performance.id"
                @changed="refresh()"
              />
            </div>
          </PageSection>
        </UForm>
      </PageFrame>
    </template>
  </DataBoundary>
</template>
