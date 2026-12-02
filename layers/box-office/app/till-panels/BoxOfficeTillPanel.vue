<!-- Box office's panel in the till (R-3, R-4, R-5, BO-30, BO-54): tickets for somebody at the desk, a
     reservation found by its reference or desk code, changed to who actually came, and paid for, or
     the difference on an exchange to dearer tickets, sent here from the booking's page. The panel
     only says what is in it; the till adds it up and takes the payment. -->
<script setup lang="ts">
import type { Buyer } from '../components/BoxOfficeBuyerPicker.vue'
import type { TillUpgrade } from '../components/BoxOfficeTillPasses.vue'
import { TILL_COUNTER, tillKey, useTillCounter, type TillPerformance, type TillRow, type TillSaleLine } from '../composables/useTillCounter'
import { TILL_FOUND, useTillFound } from '../composables/useTillFound'
import { useTillPasses, type TillRefusal } from '../composables/useTillPasses'
import { useTillSold } from '../composables/useTillSold'

interface PendingExchange { orderId: string, reference: string, performanceId: string, lines: { lineId: string, bandId: string, ticketTypeId: string }[], expectedDifferenceMinor: number }

/** `settled`: the till payment just taken that this panel sold something in, until the next customer. `pricing`: the till's codes and promotions picked, which the summary was priced with. */
const props = defineProps<{ modelValue: unknown, locked: boolean, summary: { lines: { label: string, amountMinor: number }[], amountMinor: number } | null, settled?: string | null, pricing?: { codes: string[], staff: { promotionId: string, reason?: string }[] } }>()
/** One line on the till's receipt; `more` and `fewer` draw its stepper there. */
interface ReceiptLine { key: string, label: string, detail?: string, quantity: number, amountMinor: number, more?: () => void, fewer?: () => void }
/** Another way to finish the sale, which the till offers beside its ways to pay at the console. */
interface ReceiptAction { key: string, label: string, icon?: string, loading?: boolean, run: () => void }
const emit = defineEmits<{
  'update:modelValue': [unknown]
  /** The tickets for the till's receipt, with their steppers, and what was last added (till proposal, 17 November 2026). */
  'receipt': [{ lines: ReceiptLine[], added: { label: string, undo: () => void } | null, actions?: ReceiptAction[], needsReceipt?: boolean } | null]
}>()

const { t } = useT()
const { $api } = useNuxtApp()
const { money } = await useMoney()
const { dateTime } = useDates()
const { toRefusal } = useRefusal()
const route = useRoute()
const router = useRouter()

// An exchange to dearer tickets, from the booking's page: the difference is all this panel holds.
function readExchange(value: unknown): PendingExchange | null {
  if (typeof value !== 'string') return null
  try {
    const parsed = JSON.parse(value) as PendingExchange
    return parsed && typeof parsed.orderId === 'string' && Array.isArray(parsed.lines) && Number.isInteger(parsed.expectedDifferenceMinor) ? parsed : null
  }
  catch {
    return null
  }
}
const exchange = ref<PendingExchange | null>(readExchange(route.query.exchange))
function dropExchange() {
  exchange.value = null
  const { exchange: _, ...query } = route.query
  void router.replace({ query })
}

const { data } = await useAPI<{ performances: TillPerformance[], admit?: boolean, email?: boolean }>('/api/box-office/desk/performances', { key: 'box-office:desk-performances', default: () => ({ performances: [] }) })
// The "Admit now" box is a setting (box-office.sales.desk-admit): off, the door lets everyone in.
const admitOffered = computed(() => data.value?.admit !== false)
const performances = computed(() => data.value?.performances ?? [])

// One search box finds a booking to collect; with none found, the panel sells walk-up tickets.
const mode = ref<'sell' | 'collect'>('sell')
const admit = ref(false)
// Who the tickets are emailed to is the till's receipt box (Matt, 18 November): the receipt carries them.
const refusal = ref<TillRefusal | null>(null)

// Selling: how many of each kind of ticket for one performance, from a staff hold's places where one is open (BO-36).
const performanceId = ref<string | undefined>(performances.value[0]?.performanceId)
const performance = computed(() => performances.value.find(p => p.performanceId === performanceId.value))
const choices = computed(() => performances.value.map(p => ({ value: p.performanceId, label: `${p.title}, ${dateTime(p.startsAt)}` })))
const { hold, loadHold, dropHold, heldIn } = useTillHold()
const holdHere = computed(() => !!hold.value && hold.value.performanceId === performanceId.value)
const counter = useTillCounter(performance, bandId => (holdHere.value ? heldIn(bandId) : 0))
provide(TILL_COUNTER, counter)
const { bands, quantities, references, holders, lastAdded, naming, rowLabel, addOne, takeOne, unnamed, saleTickets, swapTicket, saleRows, saleLines, empty, restoreLines } = counter
const passes = useTillPasses(performanceId, refusal)
const { entries: passEntries, buys: passBuys, collect: passCollect, found: passFound } = passes
// A performance whose production has one price throughout sells in one section, which is not named.
const oneSection = (id: string | undefined) => {
  const rows = performances.value.find(p => p.performanceId === id)?.rows ?? []
  return rows.length > 0 && rows.every(r => r.bandId === rows[0]!.bandId)
}
watch(hold, (h) => {
  if (h && performances.value.some(p => p.performanceId === h.performanceId)) performanceId.value = h.performanceId
})
watch(performanceId, () => {
  if (hold.value && hold.value.performanceId !== performanceId.value) dropHold()
  empty()
  passes.drop()
})
/** The sale is made, reserved or put away: the counter and its passes start again. */
function sold() {
  empty()
  passes.drop()
  tell(null)
}

// Nothing to pay, such as a pass's entry alone: booked here, without the till's payment.
const issuing = ref(false)
const issued = ref<{ orderId: string, reference: string } | null>(null)
const inSale = computed(() => props.modelValue !== null && props.modelValue !== undefined)
const canIssue = computed(() => mode.value === 'sell' && passEntries.value.length > 0 && props.summary?.amountMinor === 0 && inSale.value)
async function issueFree() {
  issuing.value = true
  refusal.value = null
  try {
    issued.value = await $api<{ orderId: string, reference: string }>('/api/box-office/desk/issue', { method: 'POST', body: { sale: props.modelValue } })
    sold()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    issuing.value = false
  }
}

// Reserved for somebody to pay later, at the desk or by phone (BO-34).
const reserveOpen = ref(false)
const reservedDone = ref<{ orderId: string, reference: string } | null>(null)
const canReserve = computed(() => mode.value === 'sell' && !exchange.value && !passCollect.value.length && (props.summary?.amountMinor ?? 0) > 0 && inSale.value)
function reserved(done: { orderId: string, reference: string }) {
  reservedDone.value = done
  issued.value = null
  sold()
}

// Beside the till's ways to pay: book what costs nothing, or reserve the sale to pay later.
function panelActions(): ReceiptAction[] {
  return [
    ...(canIssue.value ? [{ key: 'book', icon: 'i-lucide-check', loading: issuing.value, label: t(admit.value ? 'box-office.screens.panel.pass.book-admit' : 'box-office.screens.panel.pass.book', { count: passEntries.value.length }), run: () => void issueFree() }] : []),
    ...(canReserve.value ? [{ key: 'reserve', icon: 'i-lucide-calendar-clock', label: t('box-office.screens.panel.reserve.open'), run: () => { reserveOpen.value = true } }] : []),
  ]
}
watch([canIssue, canReserve, issuing], () => {
  if (mode.value === 'sell' && !exchange.value && performance.value) sendReceipt(saleRows())
})

// Collecting: one booking, found by what the buyer shows.
const found = useTillFound({ refusal, performances, admit, money, pass: { look: passes.look, found: passes.foundPass }, onSearch: () => { issued.value = null } })
provide(TILL_FOUND, found)
const { order, matches, query, find, clear } = found

function tell(value: unknown) {
  lastSaid = JSON.stringify(value)
  emit('update:modelValue', value)
}
// The receipt's lines for a walk-up sale: one for each kind of ticket in the sale, at its price, so
// the total shows before the server's. A code or discount is the till's, and its saving the till's line.
function sendReceipt(rows: TillRow[]) {
  if (exchange.value || mode.value !== 'sell' || !performance.value) return emit('receipt', null)
  const show = performance.value
  const detail = t('box-office.screens.panel.receipt-detail', { title: show.title, when: dateTime(show.startsAt) })
  const added = rows.find(r => tillKey(r) === lastAdded.value)
  emit('receipt', {
    actions: panelActions(),
    // New tickets or a pass need an email for their receipt, where the theatre says so (box-office.sales.desk-email).
    needsReceipt: data.value?.email === true && (rows.length > 0 || passBuys.value.length > 0),
    lines: [...rows.map((r) => {
      const quantity = quantities.value[tillKey(r)]!
      return { key: tillKey(r), label: rowLabel(r), detail, quantity, amountMinor: r.amountMinor * quantity, more: () => addOne(r), fewer: () => takeOne(r) }
    }), ...passes.receipt(detail)],
    added: added ? { label: rowLabel(added), undo: () => takeOne(added) } : null,
  })
}
function say() {
  if (exchange.value) {
    const { reference: _, ...body } = exchange.value
    tell({ exchange: body })
    emit('receipt', null)
    return
  }
  if (mode.value === 'sell') {
    const lines = saleLines()
    tell((lines.length || passes.hasPasses.value) && performance.value ? { performanceId: performance.value.performanceId, lines, admit: admit.value, ...passes.body(), ...(holdHere.value ? { fromHold: hold.value!.holdId } : {}) } : null)
    sendReceipt(saleRows())
  }
  else {
    emit('receipt', null)
    tell(order.value?.state === 'reserved' && order.value.totalMinor > 0 ? { orderId: order.value.orderId, expectedTotalMinor: order.value.totalMinor, admit: admit.value } : null)
  }
}
watch([mode, admit, quantities, references, holders, order, exchange, lastAdded, passEntries, passBuys, passCollect, hold], say, { deep: true })
// A booking found, or several to pick from, is what the panel shows; with none, it sells walk-up tickets.
watch([order, matches], () => {
  mode.value = order.value || matches.value.length ? 'collect' : 'sell'
})
onMounted(() => {
  if (exchange.value) say()
  // Sent from the door with a reservation to pay for (`?collect=<reference>`): it is found at once.
  const collect = route.query.collect
  if (typeof collect === 'string' && collect.trim()) {
    mode.value = 'collect'
    query.value = collect
    void find(collect)
    const { collect: _, ...rest } = route.query
    void router.replace({ query: rest })
  }
})

// What the panel last said, so a value the till hands back can be told from its own.
let lastSaid = 'null'
// The till hands back what a sale was for when it picks a payment up after a reload: the
// performance and how many of each ticket are shown again, as they were.
async function restore(value: { performanceId?: unknown, lines?: unknown, admit?: unknown, passes?: unknown, buy?: unknown, collect?: unknown, cover?: unknown, fromHold?: unknown }) {
  if (typeof value.performanceId !== 'string' || !Array.isArray(value.lines)) return
  if (typeof value.fromHold === 'string') await loadHold(value.fromHold)
  order.value = null
  matches.value = []
  mode.value = 'sell'
  performanceId.value = value.performanceId
  await nextTick() // the performance's watcher empties the quantities first
  restoreLines(value.lines as TillSaleLine[])
  admit.value = value.admit === true && admitOffered.value
  await passes.restore(value)
}

// The till empties every panel after a sale, and when the seller clears the sale.
watch(() => [props.modelValue, props.locked] as const, ([now], [, wasLocked]) => {
  if (now !== null && now !== undefined) {
    if (typeof now === 'object' && JSON.stringify(now) !== lastSaid) void restore(now as Record<string, unknown>)
    return
  }
  // A holder ticket still to be named, such as a wheelchair space, is not in the sale yet, so the
  // panel says there is nothing; its own word coming back leaves the ticket waiting to be named.
  if (lastSaid === 'null' && naming.value.some(r => unnamed(r) > 0)) return
  // Emptied by the till rather than by this panel saying there is nothing.
  const fromTill = lastSaid !== 'null'
  lastSaid = 'null'
  if (exchange.value) dropExchange()
  empty()
  // The next buyer never sees who the last one was, nor uses their passes.
  if (passes.hasPasses.value || passFound.value) passes.drop()
  if (!order.value || mode.value !== 'collect') return
  // After a sale the booking is found again, to show it paid; the receipt's Clear puts it away.
  if (fromTill && !wasLocked) clear()
  else if (order.value.state === 'reserved') void find(order.value.reference)
})

const { sold: soldOrders, refusal: soldRefusal, busy: soldBusy, admit: admitSold } = useTillSold(() => props.settled)
// A sale from a hold leaves it fewer places, or none.
watch(() => props.settled, (intent) => {
  if (intent && hold.value) void loadHold(hold.value.holdId)
})

// Upgrading someone who has a booking to a pass (Matt, 19 November): the pass is sold on its own to
// the booking's buyer, and their tickets for shows it covers, tonight's included, become its entries.
const upgrade = ref<TillUpgrade | null>(null)
const canUpgrade = computed(() => !!order.value && (order.value.state === 'confirmed' || order.value.state === 'reserved') && performances.value.some(p => p.performanceId === order.value!.lines[0]?.performanceId))
function upgradeToPass() {
  const o = order.value
  if (!o) return
  const holder: Buyer | undefined = o.accountId ? { accountId: o.accountId, label: o.buyer ?? o.reference } : undefined
  const at = o.lines[0]?.performanceId
  clear()
  if (at && at !== performanceId.value) performanceId.value = at
  void nextTick(() => {
    upgrade.value = { holder }
  })
}
</script>

<template>
  <BoxOfficeTillSold
    v-if="settled && soldOrders.length"
    :orders="soldOrders"
    :busy="soldBusy"
    :refusal="soldRefusal"
    :one-section="oneSection"
    @admit="admitSold"
  />
  <div
    v-else-if="exchange"
    class="space-y-3 rounded-lg border border-default p-4"
  >
    <h3 class="font-medium">
      {{ t('box-office.screens.panel.exchange.title', { reference: exchange.reference }) }}
    </h3>
    <p class="text-sm">
      {{ t('box-office.screens.panel.exchange.description', { count: exchange.lines.length }) }}
    </p>
    <p class="font-medium">
      {{ t('box-office.screens.panel.due', { amount: money(exchange.expectedDifferenceMinor) }) }}
    </p>
    <UButton
      :label="t('box-office.screens.panel.exchange.cancel')"
      color="neutral"
      variant="link"
      :disabled="locked"
      @click="dropExchange"
    />
  </div>
  <div
    v-else
    class="space-y-4"
  >
    <RefusalNotice :refusal="refusal" />
    <UAlert
      v-if="reservedDone"
      color="success"
      variant="subtle"
      icon="i-lucide-check"
      :title="t('box-office.screens.panel.reserve.done', { reference: reservedDone.reference })"
      :description="t('box-office.screens.panel.reserve.done-help')"
      :actions="[{ label: t('box-office.screens.panel.sold.open'), color: 'neutral', variant: 'outline', to: `/console/box-office/orders/${reservedDone.orderId}` }, { label: t('box-office.screens.panel.pass.dismiss'), color: 'neutral', variant: 'link', onClick: () => { reservedDone = null } }]"
    />
    <UAlert
      v-if="issued"
      color="success"
      variant="subtle"
      icon="i-lucide-check"
      :title="t('box-office.screens.panel.pass.booked', { reference: issued.reference })"
      :actions="[{ label: t('box-office.screens.panel.sold.open'), color: 'neutral', variant: 'outline', to: `/console/box-office/orders/${issued.orderId}` }, { label: t('box-office.screens.panel.pass.dismiss'), color: 'neutral', variant: 'link', onClick: () => { issued = null } }]"
    />
    <BoxOfficeTillFind :locked="locked" />
    <BoxOfficeTillFound
      :locked="locked"
      :admit="admit"
      :in-sale="inSale"
      :can-upgrade="canUpgrade"
      @upgrade="upgradeToPass"
    />
    <!-- Walk-up: tickets for tonight's show, one tile a kind of ticket; the receipt holds how many. -->
    <template v-if="!order && !matches.length">
      <p
        v-if="!performances.length"
        class="text-sm text-muted"
      >
        {{ t('box-office.screens.panel.no-performances') }}
      </p>
      <BoxOfficeTillHold
        v-if="hold"
        :hold="hold"
        :here="holdHere"
        :locked="locked"
        @stop="dropHold"
      />
      <section
        v-if="performances.length && performance"
        class="space-y-4"
        :aria-labelledby="`walk-up-${performance.performanceId}`"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3
            :id="`walk-up-${performance.performanceId}`"
            class="font-medium"
          >
            {{ t('box-office.screens.panel.walk-up', { title: performance.title, when: dateTime(performance.startsAt) }) }}
          </h3>
          <UBadge
            v-if="bands.length === 1"
            color="neutral"
            variant="outline"
            :label="t('box-office.screens.panel.left', { count: bands[0]!.free })"
          />
        </div>
        <p
          v-if="performance.state === 'paused'"
          class="text-sm text-muted"
        >
          {{ t('box-office.screens.panel.paused') }}
        </p>
        <template v-else>
          <BoxOfficeTillCounter
            :labelled-by="`walk-up-${performance.performanceId}`"
            :locked="locked"
          />
          <BoxOfficeTillNaming
            v-for="row in naming"
            :key="`holders-${tillKey(row)}`"
            :row="row"
            :performance-id="performance.performanceId"
            :locked="locked"
          />
          <BoxOfficeTillPasses
            v-model:entries="passEntries"
            v-model:buys="passBuys"
            v-model:collect="passCollect"
            v-model:found="passFound"
            v-model:upgrade="upgrade"
            :performance-id="performance.performanceId"
            :locked="locked"
            :tickets="saleTickets"
            @swap="swapTicket"
          />
          <BoxOfficeTillReserve
            v-model:open="reserveOpen"
            :sale="modelValue"
            :amount-minor="summary?.amountMinor ?? 0"
            :pricing="pricing"
            :holder="passes.holder.value"
            @done="reserved"
          />
        </template>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <USelect
            v-if="choices.length > 1"
            v-model="performanceId"
            :items="choices"
            :disabled="locked"
            variant="ghost"
            icon="i-lucide-calendar"
            :aria-label="t('box-office.screens.panel.another')"
            class="min-w-0"
          />
        </div>
      </section>
    </template>

    <UCheckbox
      v-if="admitOffered"
      v-model="admit"
      :label="t('box-office.screens.panel.admit')"
      :description="t('box-office.screens.panel.admit-help')"
      :disabled="locked"
    />
  </div>
</template>
