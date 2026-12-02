<!-- Choose tickets (Box office specification, part 6; BO-10, BO-11), on its own page and in the
     booking drawer: one performance's ticket types and prices in each part of the house, with steppers. The button says what it will do and what it
     costs; pressing it holds the seats, which is when the countdown starts, and goes on to Check and
     pay. A companion ticket needs a paid ticket with it. No count of seats is ever shown. A member
     price the visitor is not signed in for can take a reference instead, such as a student ID: one
     box for each ticket, worded by Membership, shown only on that ticket type. A signed-in member's
     own membership covers their own ticket, and each further one takes the friend's (V14). Above, when latecomers
     are let in, so nobody finds out on the night. In the drawer (`drawer`), holding goes on to Check
     and pay there instead of to its page. -->
<script setup lang="ts">
import type { ButtonProps } from '@nuxt/ui'
import type { ChosenPass } from '~~/layers/box-office/app/components/BoxOfficePassBox.vue'
import type { BoughtPass, PassOnSale } from '~~/layers/box-office/app/components/BoxOfficePassOffer.vue'
import type { PassSwap } from '~~/layers/box-office/app/components/BoxOfficePassSwap.vue'
import type { PricedTicket } from '~~/layers/box-office/app/utils/offers'

interface TicketType { ticketTypeId: string, name: string, kind: string, proofNote: string | null, needsPaidTicket: boolean, amountMinor: number, offer?: { amountMinor: number, label: string, most: number | null }, most?: number, own?: number, unmet?: string, unmetHelp?: string, remedy?: { label: string, to: string }, reference?: { label: string, field?: string, noun?: string, shape: string } }
interface Seats { state: 'available' | 'limited' | 'sold-out', seatsLeft?: number, sellingFast?: true }
interface Page {
  performance: { id: string, startsAt: number, venue: string, state: string, latecomers?: string }
  production: { id: string, slug: string, title: string, subtitle: string | null, ageMin: number | null, ageRestricted: boolean }
  state: 'none' | 'draft' | 'on_sale' | 'paused' | 'closed'
  onSaleAt: number | null
  currency: string | null
  maxPerOrder: number
  seats?: Seats
  bands: { bandId: string, name: string, soldOut: boolean, seats?: Seats, types: TicketType[] }[]
  passes: { accepted: boolean, wheelchair: boolean, onSale: PassOnSale[], mine: { code: string, name: string, priceName: string, owedMinor: number, left: number | null, unusable: string | null }[] }
}

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { dateTime } = useDates()
const { money } = await useMoney()
const route = useRoute()
const props = defineProps<{ performanceId: string, drawer?: boolean, changing?: boolean }>()
const emit = defineEmits<{ held: [] }>()
const performanceId = computed(() => props.performanceId)

const { data, refresh } = await useAPI<Page>(() => `/api/box-office/book/performances/${encodeURIComponent(performanceId.value)}`, { key: `box-office:book:${performanceId.value}` })
// This performance's own booking page: where signing in comes back to, and where Change tickets returns.
const here = computed(() => (data.value ? `/book/${data.value.production.slug}/${data.value.performance.id}` : route.path))

const counts = ref<Record<string, number>>({})
const keyOf = (bandId: string, typeId: string) => `${bandId} ${typeId}`
const { viewer } = useViewer()
// Each reference box has an id of its own, so its label never points at the stepper (UFormField's id).
const referenceId = useId()
// What to do about a price that cannot be chosen: the source's way to put it right, or signing in.
const remedyOf = (type: TicketType) => type.remedy ?? (type.unmet && !type.unmetHelp && !viewer.value.signedIn ? { label: t('box-office.book.sign-in'), to: `/sign-in?next=${encodeURIComponent(here.value)}` } : undefined)
// A price limited per person says so once the limit is reached.
const atMost = (bandId: string, type: TicketType) => !forFriends(type) && type.most !== undefined && type.most < (data.value?.maxPerOrder ?? Infinity) && (counts.value[keyOf(bandId, type.ticketTypeId)] ?? 0) >= type.most
const chosen = computed(() => (data.value?.bands ?? []).flatMap(b => b.types.map(type => ({ band: b, type, quantity: counts.value[keyOf(b.bandId, type.ticketTypeId)] ?? 0 }))).filter(c => c.quantity > 0))
// Passes added by their codes (BO-64): one entry each, at no charge. A signed-in holder's own pass is there already.
const passes = ref<ChosenPass[]>((data.value?.passes.mine ?? []).filter(m => !m.unusable).slice(0, 1).map(m => ({ code: m.code, name: m.name, priceName: m.priceName, owedMinor: m.owedMinor, wheelchair: false, own: true })))
// Passes bought with this booking: each gives its first entry here.
const buying = ref<BoughtPass[]>([])
// Tickets swapped for a pass (mock-up approved by Matt, 18 November): each becomes a pass bought
// here, whose first entry is tonight in the same part of the house. Swapping one takes it off its
// ticket's count, and its reference with it (Matt, 19 November), so the count of people stays.
const swaps = ref<PassSwap[]>([])
const swapped = computed(() => swaps.value.reduce((sum, s) => sum + s.count, 0))
// Tickets the signed-in buyer already has for other shows, for the passes swapped for to cover (Matt, 19 November).
const covered = ref<string[]>([])
const coverCredit = ref(0)
const quantity = computed(() => chosen.value.reduce((sum, c) => sum + c.quantity, 0) + passes.value.length + buying.value.length + swapped.value)
// A pass type with a price offered instead of a ticket is offered as a swap; any other as a pass to add.
const swappable = computed(() => (data.value?.passes.onSale ?? []).filter(p => p.prices.some(price => price.insteadOf.length)))
const holdsOwn = computed(() => (data.value?.passes.mine ?? []).some(m => !m.unusable))
// Each kind of ticket chosen, counting those swapped for a pass, so a swap row stays while its tickets are passes.
const kinds = computed(() => {
  const map = new Map<string, { ticketTypeId: string, name: string, amountMinor: number, quantity: number }>()
  const add = (type: { ticketTypeId: string, name: string, amountMinor: number }, quantity: number) => {
    const was = map.get(type.ticketTypeId)
    map.set(type.ticketTypeId, { ticketTypeId: type.ticketTypeId, name: type.name, amountMinor: Math.min(was?.amountMinor ?? Infinity, type.amountMinor), quantity: (was?.quantity ?? 0) + quantity })
  }
  for (const c of chosen.value) add(c.type, c.quantity)
  for (const swap of swaps.value) {
    const type = (data.value?.bands ?? []).flatMap(b => b.types).find(x => x.ticketTypeId === swap.ticketTypeId)
    if (type) add(type, swap.count)
  }
  return [...map.values()]
})
function setSwapCount(row: Omit<PassSwap, 'count' | 'references' | 'bands'>, n: number) {
  const next = swapTickets({ counts: counts.value, references: references.value, swaps: swaps.value }, chosen.value.map(c => keyOf(c.band.bandId, c.type.ticketTypeId)), row, n)
  counts.value = next.counts
  references.value = next.references
  swaps.value = next.swaps
}
// What is asked for: the tickets left, and a pass bought for each ticket swapped, in its part of the house.
const asked = computed(() => {
  const firstBand = data.value?.bands[0]?.bandId ?? ''
  const buys = swaps.value.flatMap(swap => Array.from({ length: swap.count }, (_, n) => {
    const reference = swap.references[n]?.trim()
    return { passTypeId: swap.passTypeId, passPriceId: swap.passPriceId, bandId: swap.bands?.[n] ?? firstBand, ...(reference ? { reference } : {}) }
  }))
  return { lines: chosen.value, buys }
})
const swapMinor = computed(() => swaps.value.reduce((sum, s) => sum + s.amountMinor * s.count, 0))
const passMinor = computed(() => buying.value.reduce((sum, b) => sum + b.amountMinor, 0) + swapMinor.value - (asked.value.buys.length ? coverCredit.value : 0))
// A promo code (BO-17), tried before holding so the saving shows; sent with the hold, which applies it again.
const promoInput = ref('')
const promo = ref<{ code: string, maxPerOrder: number | null, prices: { bandId: string, ticketTypeId: string, amountMinor: number }[] } | null>(null)
const promoRefusal = ref<ReturnType<typeof toRefusal> | null>(null)
const promoBusy = ref(false)
const promoPrice = (bandId: string, typeId: string) => promo.value?.prices.find(p => p.bandId === bandId && p.ticketTypeId === typeId)?.amountMinor
async function tryCode() {
  promoRefusal.value = null
  promoBusy.value = true
  try {
    promo.value = await $api(`/api/box-office/book/performances/${encodeURIComponent(performanceId.value)}/promo`, { query: { code: promoInput.value.trim() } })
  }
  catch (e) {
    promo.value = null
    promoRefusal.value = toRefusal(e)
  }
  finally {
    promoBusy.value = false
  }
}
function dropCode() {
  promo.value = null
  promoInput.value = ''
  promoRefusal.value = null
}
// What a ticket comes to with the code typed, or else with an automatic offer, and that saving's limit for one order.
function savingOn(bandId: string, type: TicketType): Omit<PricedTicket, 'full'> {
  const coded = promoPrice(bandId, type.ticketTypeId)
  if (coded !== undefined) return { with: coded, by: promo.value!.code, most: promo.value!.maxPerOrder }
  return type.offer ? { with: type.offer.amountMinor, by: type.offer.label, most: type.offer.most } : {}
}
const totalMinor = computed(() => estimatedTotal(asked.value.lines.flatMap(c => Array.from({ length: c.quantity }, () => ({ full: c.type.amountMinor, ...savingOn(c.band.bandId, c.type) })))))
const currency = computed(() => data.value?.currency ?? undefined)
// The pass and promo code boxes open by themselves for somebody who already has one in play.
const extrasOpen = ref(passes.value.length > 0 || (data.value?.passes.mine.length ?? 0) > 0)
// A pass entry is a ticket a companion may come with, as a paid one is.
const companionAlone = computed(() => chosen.value.length > 0 && !passes.value.length && !buying.value.length && !swaps.value.length && chosen.value.every(c => c.type.needsPaidTicket))
const tooMany = computed(() => quantity.value > (data.value?.maxPerOrder ?? 0))
const atLimit = computed(() => !!data.value && quantity.value >= data.value.maxPerOrder)
// The most of one type the steppers allow: what the visitor may have, and what is left of the order's limit.
function mostOf(bandId: string, type: TicketType): number {
  const most = data.value!.maxPerOrder
  const own = counts.value[keyOf(bandId, type.ticketTypeId)] ?? 0
  return Math.max(own, Math.min(forFriends(type) ? most : (type.most ?? most), most - quantity.value + own))
}
// An amount, or "free" when there is nothing to pay.
const price = (minor: number) => (minor === 0 ? t('box-office.book.free') : money(minor, currency.value))
// The types the visitor can book now, in the theatre's order; then the ones they need something for
// (a membership, the access scheme), under Other tickets.
const groupsOf = (band: Page['bands'][number]) => ({ own: band.types.filter(type => !type.unmet), other: band.types.filter(type => !!type.unmet) })
// The Other tickets heading goes over choices only: a line that just says how to qualify, such as
// applying to the access scheme, reads as itself.
const rowsOf = (band: Page['bands'][number]) => {
  const { own, other } = groupsOf(band)
  const headed = own.length > 0 && other.some(type => typing(type))
  return [...own.map(type => ({ type, otherStart: false })), ...other.map((type, i) => ({ type, otherStart: i === 0 && headed }))]
}
// How full the house, or one part of it, is, as far as the theatre says (availability.seats-left).
const seatsNote = (s?: Seats) => s?.state === 'limited' ? (s.seatsLeft ? t('box-office.book.seats-left', { count: s.seatsLeft }) : t('box-office.book.last-few')) : s?.sellingFast ? t('box-office.book.selling-fast') : ''
const allSoldOut = computed(() => !!data.value?.bands.length && data.value.bands.every(b => b.soldOut))
// BO-06: a sold-out house offers its waiting list while that takes places.
const waitingOpen = ref(false)
watch(allSoldOut, async (out) => {
  if (!out || !import.meta.client) return
  waitingOpen.value = (await $api<{ open: boolean }>(`/api/box-office/book/performances/${encodeURIComponent(performanceId.value)}/waiting-list`).catch(() => ({ open: false }))).open
}, { immediate: true })
// A link the source gives for someone who could qualify, which comes back here afterwards.
const helpLink = (help: string) => `${help}${help.includes('?') ? '&' : '?'}next=${encodeURIComponent(here.value)}`
// With one type to book there is no need to name it.
function labelOf(band: Page['bands'][number], type: TicketType): string {
  const only = groupsOf(band).own.length === 1 && !type.unmet
  const amount = savingOn(band.bandId, type).with ?? type.amountMinor
  return only ? t('box-office.book.only-type', { price: price(amount) }) : t('box-office.book.type', { type: type.name, price: price(amount) })
}
// An automatic offer is named under the price it brings; a code's saving is named by the code box.
const offerNote = (band: Page['bands'][number], type: TicketType) => (type.offer && promoPrice(band.bandId, type.ticketTypeId) === undefined ? type.offer.label : '')
// What a row says under its name: how to qualify or what to bring, and the limit once it is reached.
const noteOf = (band: Page['bands'][number], type: TicketType) => [
  offerNote(band, type),
  typing(type) ? type.reference!.label : (type.proofNote ?? (type.needsPaidTicket ? t('box-office.book.needs-paid') : '')),
  atMost(band.bandId, type) ? t('box-office.book.most', { count: type.most! }) : '',
  forFriends(type) && (counts.value[keyOf(band.bandId, type.ticketTypeId)] ?? 0) >= Math.max(type.own!, 1) ? friendsNote(type) : '',
].filter(Boolean).join(' ') || undefined
// Nuxt UI passes the stepper's button props through, attributes included; its type lists props only.
const named = (label: string) => ({ 'aria-label': label }) as unknown as ButtonProps
// The stepper's buttons, named for the type ("Add a Full price ticket"), or plainly when there is one type.
const stepLabel = (band: Page['bands'][number], type: TicketType, way: 'add' | 'remove') => (groupsOf(band).own.length === 1 && !type.unmet ? t(`box-office.book.${way}-ticket`) : t(`box-office.book.${way}`, { type: type.name }))
const siteKey = useRuntimeConfig().public.turnstile?.siteKey
const challenge = ref('')
const turnstile = useTemplateRef<{ reset: () => void }>('turnstile')
// References typed for a type the visitor may have only by giving one, one for each ticket in turn.
const references = ref<Record<string, string[]>>({})
const typing = (type: TicketType) => !!type.unmet && !!type.reference
// A member's own tickets need nothing typed; each one past them is a friend's, with the friend's reference.
const forFriends = (type: TicketType) => !type.unmet && !!type.reference && type.own !== undefined
const firstTyped = (type: TicketType) => (forFriends(type) ? type.own! : 0)
const takesReferences = (type: TicketType) => typing(type) || forFriends(type)
const whose = (type: TicketType) => (type.reference!.noun && type.reference!.noun !== 'member number' ? t('box-office.book.friends.either', { noun: type.reference!.noun }) : t('box-office.book.friends.number'))
// The ticket numbers that take a reference: every one, or for a member, those past their own.
const typedNumbers = (bandId: string, type: TicketType) => Array.from({ length: Math.max(0, (counts.value[keyOf(bandId, type.ticketTypeId)] ?? 0) - firstTyped(type)) }, (_, i) => firstTyped(type) + i + 1)
const friendsNote = (type: TicketType) => (type.own ? t('box-office.book.friends.note', { count: type.own, whose: whose(type) }) : t('box-office.book.friends.none', { whose: whose(type) }))
const referencesOf = (bandId: string, typeId: string, count: number) => Array.from({ length: count }, (_, i) => (references.value[keyOf(bandId, typeId)]?.[i] ?? '').trim())
function setReference(bandId: string, typeId: string, n: number, value: string) {
  const list = [...(references.value[keyOf(bandId, typeId)] ?? [])]
  list[n] = value
  references.value = { ...references.value, [keyOf(bandId, typeId)]: list }
  if (referenceRefusal.value) refusal.value = null
}
const referencesMissing = computed(() => chosen.value.some(c => takesReferences(c.type) && referencesOf(c.band.bandId, c.type.ticketTypeId, c.quantity).slice(firstTyped(c.type)).filter(Boolean).length < c.quantity - firstTyped(c.type)))
// A member price swapped for without signing in needs what proves it, one for each pass.
const swapReferencesMissing = computed(() => swaps.value.some(s => (data.value?.passes.onSale.find(p => p.id === s.passTypeId)?.prices.find(p => p.id === s.passPriceId)?.allowed === false) && s.references.slice(0, s.count).filter(r => r?.trim()).length < s.count))
// The button is always there to press and says what is missing; only the bot check, which no field can fix, holds it back.
const checking = computed(() => !!siteKey && !challenge.value)
const ready = computed(() => quantity.value > 0 && !companionAlone.value && !tooMany.value && !referencesMissing.value && !swapReferencesMissing.value && !checking.value)
const pressed = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
// A refused reference is said beside the references typed; the notice at the top is for the rest.
const referenceRefusal = computed(() => refusal.value?.code.startsWith('box-office.requirement.reference-') ? refusal.value : null)
// A reference not found that the theatre can check by hand (Matt, 19 November): a small button sends
// it to staff as a membership request, and while that waits the buyer's account has the price.
const mayAsk = computed(() => referenceRefusal.value?.fields?.reference === 'ask')
const asking = ref(false)
const sentForCheck = ref(false)
const ASK_KEY = 'box-office:ask-check'
async function askCheck(typeId: string) {
  const typed = Object.entries(references.value).filter(([key]) => key.endsWith(` ${typeId}`)).flatMap(([, list]) => list.map(r => r?.trim()).filter(Boolean))
  if (!viewer.value.signedIn) {
    // Signing in comes back here; what was chosen and typed waits in this tab until then.
    try {
      sessionStorage.setItem(ASK_KEY, JSON.stringify({ performanceId: performanceId.value, typeId, counts: counts.value, references: references.value }))
    }
    catch { /* storage refused: the choices are typed again after signing in */ }
    await navigateTo(`/sign-in?next=${encodeURIComponent(here.value)}`)
    return
  }
  asking.value = true
  try {
    let requested = false
    for (const reference of typed) {
      const answer = await $api<{ state: 'requested' | 'met' }>('/api/box-office/book/ask-check', { method: 'POST', body: { performanceId: performanceId.value, ticketTypeId: typeId, reference } })
      requested = answer.state === 'requested'
      if (requested) break
    }
    refusal.value = null
    sentForCheck.value = requested
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    asking.value = false
  }
}
// So is a refused pass, beside the passes.
const passRefusal = computed(() => refusal.value?.code.startsWith('box-office.pass.') ? refusal.value : null)
const busy = ref(false)

// Tickets already held in this tab for this performance: a banner with the time left, and with
// Change tickets (?change=1) the choices filled in again.
const held = ref<{ expiresAt: number } | null>(null)
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(async () => {
  let waiting: { performanceId: string, typeId: string, counts: Record<string, number>, references: Record<string, string[]> } | null = null
  try {
    waiting = JSON.parse(sessionStorage.getItem(ASK_KEY) ?? 'null')
    sessionStorage.removeItem(ASK_KEY)
  }
  catch { /* nothing waiting */ }
  if (waiting?.performanceId === performanceId.value && viewer.value.signedIn) {
    counts.value = waiting.counts
    references.value = waiting.references
    await askCheck(waiting.typeId)
    return
  }
  const remembered = recallBasket()
  if (!remembered || remembered.back.split('?')[0] !== here.value) return
  const basket = await $api<{ state: string, expiresAt: number | null }>(`/api/box-office/baskets/${encodeURIComponent(remembered.orderId)}`, { headers: { 'x-basket-token': remembered.token } }).catch(() => null)
  if (basket?.state !== 'basket' || !basket.expiresAt || basket.expiresAt <= Date.now()) return
  held.value = { expiresAt: basket.expiresAt }
  timer = setInterval(() => {
    now.value = Date.now()
  }, 1000)
  if ((props.changing || route.query.change) && remembered.choices) {
    counts.value = Object.fromEntries(remembered.choices.map(c => [keyOf(c.bandId, c.ticketTypeId), c.quantity]))
    if (remembered.passes?.length || remembered.promoCode) extrasOpen.value = true
    if (remembered.passes) passes.value = remembered.passes
    if (remembered.buying) buying.value = remembered.buying
    if (remembered.swaps) swaps.value = remembered.swaps
    if (remembered.promoCode) {
      promoInput.value = remembered.promoCode
      await tryCode()
    }
  }
})
onBeforeUnmount(() => clearInterval(timer))
const heldLeft = computed(() => held.value ? Math.max(0, Math.floor((held.value.expiresAt - now.value) / 1000)) : 0)
const heldClock = computed(() => `${Math.floor(heldLeft.value / 60)}:${String(heldLeft.value % 60).padStart(2, '0')}`)

// Changing tickets: the basket held next takes the old one's place and its time, and the server lets it go (BO-11).
function changingFrom(before: ReturnType<typeof recallBasket>): { orderId: string, token: string } | null {
  return (props.changing || route.query.change) && before ? { orderId: before.orderId, token: before.token } : null
}
// Another basket left from earlier is let go once new tickets are held.
function letGoEarlier(before: ReturnType<typeof recallBasket>, held: string) {
  if (before && before.orderId !== held)
    void $api(`/api/box-office/baskets/${encodeURIComponent(before.orderId)}/release`, { method: 'POST', body: {}, headers: { 'x-basket-token': before.token } }).catch(() => undefined)
}

async function hold() {
  pressed.value = true
  if (!ready.value) return
  refusal.value = null
  busy.value = true
  const before = recallBasket()
  const replaces = changingFrom(before)
  try {
    const basket = await $api<{ orderId: string, token: string, expiresAt: number }>('/api/box-office/baskets', {
      method: 'POST',
      body: { performanceId: performanceId.value, lines: asked.value.lines.filter(c => c.quantity > 0).map(c => ({ bandId: c.band.bandId, ticketTypeId: c.type.ticketTypeId, quantity: c.quantity, ...(takesReferences(c.type) && c.quantity > firstTyped(c.type) ? { references: referencesOf(c.band.bandId, c.type.ticketTypeId, c.quantity) } : {}) })), promoCode: promo.value?.code, ...(passes.value.length ? { passes: passes.value.map(p => ({ code: p.code, ...(p.wheelchair ? { wheelchair: true } : {}) })) } : {}), ...(buying.value.length || asked.value.buys.length ? { buy: [...buying.value.map(b => ({ passTypeId: b.passTypeId, passPriceId: b.passPriceId, ...(b.wheelchair ? { wheelchair: true } : {}) })), ...asked.value.buys] } : {}), ...(covered.value.length && asked.value.buys.length ? { cover: covered.value } : {}), ...(replaces ? { replaces } : {}) },
      headers: challenge.value ? { 'cf-turnstile-response': challenge.value } : {},
    })
    if (!replaces) letGoEarlier(before, basket.orderId)
    rememberBasket({ orderId: basket.orderId, token: basket.token, back: here.value, choices: chosen.value.map(c => ({ bandId: c.band.bandId, ticketTypeId: c.type.ticketTypeId, quantity: c.quantity })), promoCode: promo.value?.code, passes: passes.value, buying: buying.value, swaps: swaps.value })
    if (props.drawer) emit('held')
    else await navigateTo('/book/basket')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    // The token was used up by the refused hold: run the check again for a new one.
    turnstile.value?.reset()
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div
    v-if="data"
    class="space-y-6"
  >
    <p
      v-if="data.production.ageMin !== null"
      class="flex items-center gap-2"
      :class="data.production.ageRestricted ? 'font-medium' : 'text-sm text-muted'"
    >
      <UIcon
        :name="data.production.ageRestricted ? 'i-lucide-id-card' : 'i-lucide-info'"
        class="shrink-0"
      />
      {{ data.production.ageRestricted ? t('box-office.book.age.restricted', { age: data.production.ageMin }) : t('box-office.book.age.recommended', { age: data.production.ageMin }) }}
    </p>
    <LatecomersNote
      v-if="data.performance.latecomers"
      :rule="data.performance.latecomers"
      rules
    />
    <UAlert
      v-if="heldLeft > 0"
      color="info"
      variant="subtle"
      icon="i-lucide-timer"
      :title="t('box-office.book.held.title', { time: heldClock })"
      :actions="[{ label: t('box-office.book.held.go'), ...(drawer ? { onClick: () => emit('held') } : { to: '/book/basket' }), color: 'neutral', variant: 'outline' }]"
    />
    <UAlert
      v-if="data.state !== 'on_sale'"
      color="neutral"
      variant="subtle"
      icon="i-lucide-info"
      :title="t(`box-office.book.state.${data.state}`, { when: data.onSaleAt ? dateTime(data.onSaleAt) : '' })"
    />
    <template v-else-if="allSoldOut">
      <UAlert
        color="neutral"
        variant="subtle"
        icon="i-lucide-ticket-x"
        :title="t('box-office.book.all-sold-out')"
        :description="t('box-office.book.all-sold-out-remedy')"
      />
      <UButton
        v-if="waitingOpen"
        :to="`${here}/waiting-list`"
        :label="t('box-office.book.join-waiting-list')"
      />
      <UButton
        :to="`/whats-on/${data.production.slug}`"
        color="neutral"
        variant="outline"
        :label="t('box-office.book.other-dates')"
      />
    </template>
    <template v-else>
      <RefusalNotice :refusal="referenceRefusal || passRefusal ? null : refusal" />
      <UButton
        v-if="refusal?.detail?.to"
        :to="refusal.detail.to"
        color="neutral"
        variant="outline"
        :label="t('box-office.book.ask.join-page')"
      />
      <UAlert
        v-if="sentForCheck"
        color="success"
        variant="subtle"
        icon="i-lucide-mail-check"
        :title="t('box-office.book.ask.sent')"
        :description="t('box-office.book.ask.sent-help')"
      />
      <p
        v-if="seatsNote(data.seats)"
        class="text-sm font-medium text-highlighted"
      >
        {{ seatsNote(data.seats) }}
      </p>
      <section
        v-for="band in data.bands"
        :key="band.bandId"
        class="space-y-3"
      >
        <div
          v-if="data.bands.length > 1"
          class="flex flex-wrap items-baseline gap-x-3"
        >
          <h2 class="text-lg font-semibold">
            {{ band.name }}
          </h2>
          <span
            v-if="!band.soldOut && seatsNote(band.seats)"
            class="text-sm text-muted"
          >{{ seatsNote(band.seats) }}</span>
        </div>
        <p
          v-if="band.soldOut"
          class="text-sm text-muted"
        >
          {{ data.bands.length > 1 ? t('box-office.book.sold-out') : t('box-office.book.all-sold-out') }}
        </p>
        <template v-else>
          <template
            v-for="{ type, otherStart } in rowsOf(band)"
            :key="type.ticketTypeId"
          >
            <h3
              v-if="otherStart"
              class="pt-2 text-sm font-medium text-muted"
            >
              {{ t('box-office.book.other-tickets') }}
            </h3>
            <!-- A type the visitor cannot have and cannot qualify for here is one line, saying how they might. -->
            <p
              v-if="type.unmet && !typing(type)"
              class="text-sm"
            >
              <ULink
                v-if="type.unmetHelp"
                :to="helpLink(type.unmetHelp)"
                class="text-primary underline"
              >
                {{ type.unmet }}
              </ULink>
              <template v-else>
                <span class="font-medium">{{ type.name }}</span>: <span class="text-muted">{{ type.unmet }}</span>
              </template>
              <template v-if="remedyOf(type)">
                {{ ' ' }}<ULink
                  :to="remedyOf(type)!.to"
                  class="text-primary underline"
                >
                  {{ remedyOf(type)!.label }}
                </ULink>
              </template>
            </p>
            <!-- One row a ticket: what it is and costs on the left, its stepper on the right, big enough for a thumb. -->
            <div
              v-else
              class="space-y-2"
            >
              <UFormField
                :label="labelOf(band, type)"
                :description="noteOf(band, type)"
                orientation="horizontal"
                size="lg"
                :ui="{ root: 'items-center gap-4', wrapper: 'min-w-0', container: 'w-36 shrink-0' }"
              >
                <template #label>
                  {{ labelOf(band, type) }}
                  <s
                    v-if="savingOn(band.bandId, type).with !== undefined"
                    class="ms-1 font-normal text-muted"
                  ><span class="sr-only">{{ t('box-office.book.was') }} </span>{{ price(type.amountMinor) }}</s>
                </template>
                <FieldNumber
                  v-model="counts[keyOf(band.bandId, type.ticketTypeId)]"
                  :min="0"
                  :max="mostOf(band.bandId, type)"
                  :default-value="0"
                  size="xl"
                  :increment="named(stepLabel(band, type, 'add'))"
                  :decrement="named(stepLabel(band, type, 'remove'))"
                  :ui="{ root: 'w-full', increment: '[&_button:disabled]:opacity-40', decrement: '[&_button:disabled]:opacity-40' }"
                />
              </UFormField>
              <template v-if="takesReferences(type) && (counts[keyOf(band.bandId, type.ticketTypeId)] ?? 0) > firstTyped(type)">
                <UFormField :error="referenceRefusal?.reason">
                  <div class="space-y-2">
                    <UInput
                      v-for="n in typedNumbers(band.bandId, type)"
                      :id="`${referenceId}-${band.bandId}-${type.ticketTypeId}-${n}`"
                      :key="n"
                      :model-value="references[keyOf(band.bandId, type.ticketTypeId)]?.[n - 1] ?? ''"
                      :aria-label="forFriends(type) ? t('box-office.book.friends.reference', { whose: whose(type), n }) : t('box-office.book.reference', { label: type.reference!.field ?? type.reference!.label, n })"
                      :placeholder="t('box-office.book.reference-placeholder', { n })"
                      autocomplete="off"
                      maxlength="64"
                      size="lg"
                      class="block max-w-xs"
                      @update:model-value="setReference(band.bandId, type.ticketTypeId, n - 1, String($event))"
                    />
                  </div>
                </UFormField>
                <UButton
                  v-if="mayAsk && typing(type)"
                  size="xs"
                  color="neutral"
                  variant="link"
                  class="px-0"
                  :loading="asking"
                  :label="t('box-office.book.ask.button')"
                  @click="askCheck(type.ticketTypeId)"
                />
              </template>
            </div>
          </template>
        </template>
      </section>
      <BoxOfficePassSwap
        v-if="swappable.length && !holdsOwn"
        v-model="swaps"
        :passes="swappable"
        :chosen="kinds"
        :currency="currency"
        @count="setSwapCount"
      />
      <BoxOfficePassCovers
        v-if="viewer.signedIn && swaps.length && !holdsOwn"
        v-model="covered"
        v-model:credit="coverCredit"
        :performance-id="performanceId"
        :swaps="swaps"
        :currency="currency"
      />
      <p
        v-if="swapReferencesMissing"
        class="text-sm text-muted"
      >
        {{ t('box-office.book.swap.references-missing') }}
      </p>
      <BoxOfficePassOffer
        v-for="pass in data.passes.onSale.filter(p => !swappable.includes(p))"
        :key="pass.id"
        v-model="buying"
        :pass="pass"
        :currency="currency"
        :wheelchair="data.passes.wheelchair"
      />
      <!-- A pass code or a promo code: one quiet line until somebody has one (Matt, 21 November 2026). -->
      <UButton
        v-if="!extrasOpen"
        color="neutral"
        variant="link"
        icon="i-lucide-ticket-percent"
        :label="t(data.passes.accepted ? 'box-office.book.extras.both' : 'box-office.book.extras.promo')"
        class="px-0"
        @click="extrasOpen = true"
      />
      <template v-else>
        <BoxOfficePassBox
          v-if="data.passes.accepted"
          v-model="passes"
          start-open
          :performance-id="performanceId"
          :mine="data.passes.mine"
          :wheelchair="data.passes.wheelchair"
          :refusal="passRefusal"
        />
        <UFormField
          :label="t('box-office.book.promo.label')"
          name="promoCode"
          :error="promoRefusal?.reason"
          :help="promo ? t('box-office.book.promo.applied', { code: promo.code }) : undefined"
        >
          <div class="flex flex-wrap items-center gap-2">
            <UInput
              v-model="promoInput"
              :disabled="!!promo"
              autocomplete="off"
              maxlength="40"
              class="w-48"
              @keydown.enter.prevent="tryCode"
            />
            <UButton
              v-if="!promo"
              :label="t('box-office.book.promo.apply')"
              color="neutral"
              variant="outline"
              :loading="promoBusy"
              :disabled="!promoInput.trim()"
              @click="tryCode"
            />
            <UButton
              v-else
              :label="t('box-office.book.promo.remove')"
              color="neutral"
              variant="ghost"
              @click="dropCode"
            />
          </div>
        </UFormField>
      </template>
      <p
        v-if="pressed && !quantity"
        class="text-sm text-error"
        role="alert"
      >
        {{ t('box-office.book.choose-one') }}
      </p>
      <p
        v-if="companionAlone"
        class="text-sm text-error"
        role="alert"
      >
        {{ t('box-office.book.companion-alone') }}
      </p>
      <p
        v-if="referencesMissing"
        class="text-sm"
        :class="pressed ? 'text-error' : 'text-muted'"
        :role="pressed ? 'alert' : undefined"
      >
        {{ t('box-office.book.references-missing') }}
      </p>
      <p
        v-if="atLimit"
        class="text-sm"
        :class="tooMany ? 'text-error' : 'text-muted'"
        :role="tooMany ? 'alert' : 'status'"
      >
        {{ t('box-office.book.too-many', { count: data.maxPerOrder }) }}
      </p>
      <TurnstileCheck
        ref="turnstile"
        @token="challenge = $event"
      />
      <!-- The button stays in reach while the list scrolls, on the page and in the drawer. -->
      <div class="sticky-bar">
        <UButton
          size="xl"
          class="justify-center max-sm:w-full"
          :loading="busy"
          :disabled="checking"
          :label="quantity ? (buying.length || swaps.length ? t('box-office.book.hold-with-pass', { count: quantity, total: money(totalMinor + passMinor, currency) }) : totalMinor === 0 ? t('box-office.book.hold-free', { count: quantity }) : t('box-office.book.hold', { count: quantity, total: money(totalMinor, currency) })) : t('box-office.book.continue')"
          @click="hold"
        />
      </div>
    </template>
  </div>
</template>
