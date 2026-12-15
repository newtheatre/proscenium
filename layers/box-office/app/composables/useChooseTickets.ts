// Choose tickets' state (BO-10, BO-11, BO-17, BO-64): how many of each ticket type, the references a
// member price takes, passes and swaps, the promo code, and the total. Shared with its parts by injection.
import type { InjectionKey, Ref } from 'vue'
import type { ChosenPass } from '../components/BoxOfficePassBox.vue'
import type { BoughtPass, PassOnSale } from '../components/BoxOfficePassOffer.vue'
import type { PassSwap } from '../components/BoxOfficePassSwap.vue'
import type { PricedTicket } from '../utils/offers'

export interface ChooseType { ticketTypeId: string, name: string, kind: string, proofNote: string | null, needsPaidTicket: boolean, amountMinor: number, offer?: { amountMinor: number, label: string, most: number | null }, most?: number, own?: number, unmet?: string, unmetHelp?: string, remedy?: { label: string, to: string }, reference?: { label: string, field?: string, noun?: string, shape: string } }
export interface ChooseSeats { state: 'available' | 'limited' | 'sold-out', seatsLeft?: number, sellingFast?: true }
export interface ChooseBand { bandId: string, name: string, soldOut: boolean, seats?: ChooseSeats, types: ChooseType[] }
export interface ChoosePage {
  performance: { id: string, startsAt: number, venue: string, state: string, latecomers?: string }
  production: { id: string, slug: string, title: string, subtitle: string | null, ageMin: number | null, ageRestricted: boolean }
  state: 'none' | 'draft' | 'on_sale' | 'paused' | 'closed'
  onSaleAt: number | null
  currency: string | null
  maxPerOrder: number
  seats?: ChooseSeats
  bands: ChooseBand[]
  passes: { accepted: boolean, wheelchair: boolean, onSale: PassOnSale[], mine: { code: string, name: string, priceName: string, owedMinor: number, left: number | null, unusable: string | null }[] }
}
type Refusal = ReturnType<typeof toRefusal>

export const chooseKey = (bandId: string, typeId: string) => `${bandId} ${typeId}`
const ASK_KEY = 'box-office:ask-check'

/** References typed for a type the visitor may have only by giving one, one for each ticket in turn. */
function useChooseReferences(counts: Ref<Record<string, number>>, refusal: Ref<Refusal | null>) {
  const { t } = useT()
  const references = ref<Record<string, string[]>>({})
  const typing = (type: ChooseType) => !!type.unmet && !!type.reference
  // A member's own tickets need nothing typed; each one past them is a friend's, with the friend's reference.
  const forFriends = (type: ChooseType) => !type.unmet && !!type.reference && type.own !== undefined
  const firstTyped = (type: ChooseType) => (forFriends(type) ? type.own! : 0)
  const takesReferences = (type: ChooseType) => typing(type) || forFriends(type)
  const whose = (type: ChooseType) => (type.reference!.noun && type.reference!.noun !== 'member number' ? t('box-office.book.friends.either', { noun: type.reference!.noun }) : t('box-office.book.friends.number'))
  // The ticket numbers that take a reference: every one, or for a member, those past their own.
  const typedNumbers = (bandId: string, type: ChooseType) => Array.from({ length: Math.max(0, (counts.value[chooseKey(bandId, type.ticketTypeId)] ?? 0) - firstTyped(type)) }, (_, i) => firstTyped(type) + i + 1)
  const friendsNote = (type: ChooseType) => (type.own ? t('box-office.book.friends.note', { count: type.own, whose: whose(type) }) : t('box-office.book.friends.none', { whose: whose(type) }))
  const referencesOf = (bandId: string, typeId: string, count: number) => Array.from({ length: count }, (_, i) => (references.value[chooseKey(bandId, typeId)]?.[i] ?? '').trim())
  // A refused reference is said beside the references typed; the notice at the top is for the rest.
  const referenceRefusal = computed(() => refusal.value?.code.startsWith('box-office.requirement.reference-') ? refusal.value : null)
  function setReference(bandId: string, typeId: string, n: number, value: string) {
    const list = [...(references.value[chooseKey(bandId, typeId)] ?? [])]
    list[n] = value
    references.value = { ...references.value, [chooseKey(bandId, typeId)]: list }
    if (referenceRefusal.value) refusal.value = null
  }
  return { references, typing, forFriends, firstTyped, takesReferences, whose, typedNumbers, friendsNote, referencesOf, referenceRefusal, setReference }
}

/** A promo code (BO-17), tried before holding so the saving shows; sent with the hold, which applies it again. */
function useChoosePromo(performanceId: Ref<string>) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const promoInput = ref('')
  const promo = ref<{ code: string, maxPerOrder: number | null, prices: { bandId: string, ticketTypeId: string, amountMinor: number }[] } | null>(null)
  const promoRefusal = ref<Refusal | null>(null)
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
  return { promoInput, promo, promoRefusal, promoBusy, promoPrice, tryCode, dropCode }
}

interface Chosen { band: ChooseBand, type: ChooseType, quantity: number }

/** Passes added by their codes, bought with the booking, and swapped for tickets (BO-64). */
function useChoosePasses(data: Ref<ChoosePage | undefined>, picks: { counts: Ref<Record<string, number>>, references: Ref<Record<string, string[]>>, chosen: Ref<Chosen[]> }) {
  // One entry each, at no charge. A signed-in holder's own pass is there already.
  const passes = ref<ChosenPass[]>((data.value?.passes.mine ?? []).filter(m => !m.unusable).slice(0, 1).map(m => ({ code: m.code, name: m.name, priceName: m.priceName, owedMinor: m.owedMinor, wheelchair: false, own: true })))
  const buying = ref<BoughtPass[]>([])
  // Tickets swapped for a pass (mock-up approved by Matt, 18 November): each becomes a pass bought
  // here, whose first entry is tonight in the same part of the house; the count of people stays.
  const swaps = ref<PassSwap[]>([])
  const swapped = computed(() => swaps.value.reduce((sum, s) => sum + s.count, 0))
  // Tickets the signed-in buyer already has for other shows, for the passes swapped for to cover (Matt, 19 November).
  const covered = ref<string[]>([])
  const coverCredit = ref(0)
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
    for (const c of picks.chosen.value) add(c.type, c.quantity)
    for (const swap of swaps.value) {
      const type = (data.value?.bands ?? []).flatMap(b => b.types).find(x => x.ticketTypeId === swap.ticketTypeId)
      if (type) add(type, swap.count)
    }
    return [...map.values()]
  })
  function setSwapCount(row: Omit<PassSwap, 'count' | 'references' | 'bands'>, n: number) {
    const next = swapTickets({ counts: picks.counts.value, references: picks.references.value, swaps: swaps.value }, picks.chosen.value.map(c => chooseKey(c.band.bandId, c.type.ticketTypeId)), row, n)
    picks.counts.value = next.counts
    picks.references.value = next.references
    swaps.value = next.swaps
  }
  // A pass bought for each ticket swapped, in its part of the house.
  const buys = computed(() => swaps.value.flatMap(swap => Array.from({ length: swap.count }, (_, n) => {
    const reference = swap.references[n]?.trim()
    return { passTypeId: swap.passTypeId, passPriceId: swap.passPriceId, bandId: swap.bands?.[n] ?? data.value?.bands[0]?.bandId ?? '', ...(reference ? { reference } : {}) }
  })))
  const swapMinor = computed(() => swaps.value.reduce((sum, s) => sum + s.amountMinor * s.count, 0))
  const passMinor = computed(() => buying.value.reduce((sum, b) => sum + b.amountMinor, 0) + swapMinor.value - (buys.value.length ? coverCredit.value : 0))
  // A member price swapped for without signing in needs what proves it, one for each pass.
  const swapReferencesMissing = computed(() => swaps.value.some(s => (data.value?.passes.onSale.find(p => p.id === s.passTypeId)?.prices.find(p => p.id === s.passPriceId)?.allowed === false) && s.references.slice(0, s.count).filter(r => r?.trim()).length < s.count))
  return { passes, buying, swaps, swapped, covered, coverCredit, swappable, holdsOwn, kinds, setSwapCount, buys, passMinor, swapReferencesMissing }
}

interface AskOptions { performanceId: Ref<string>, here: Ref<string>, refresh: () => Promise<void>, counts: Ref<Record<string, number>>, references: Ref<Record<string, string[]>>, refusal: Ref<Refusal | null>, referenceRefusal: Ref<Refusal | null> }

/** A reference not found that the theatre can check by hand (Matt, 19 November): a small button sends
 *  it to staff as a membership request, and while that waits the buyer's account has the price. */
function useAskCheck(o: AskOptions) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { viewer } = useViewer()
  const mayAsk = computed(() => o.referenceRefusal.value?.fields?.reference === 'ask')
  const asking = ref(false)
  const sentForCheck = ref(false)
  async function askCheck(typeId: string) {
    const typed = Object.entries(o.references.value).filter(([key]) => key.endsWith(` ${typeId}`)).flatMap(([, list]) => list.map(r => r?.trim()).filter(Boolean))
    if (!viewer.value.signedIn) {
      // Signing in comes back here; what was chosen and typed waits in this tab until then.
      try {
        sessionStorage.setItem(ASK_KEY, JSON.stringify({ performanceId: o.performanceId.value, typeId, counts: o.counts.value, references: o.references.value }))
      }
      catch { /* storage refused: the choices are typed again after signing in */ }
      await navigateTo(`/sign-in?next=${encodeURIComponent(o.here.value)}`)
      return
    }
    asking.value = true
    try {
      let requested = false
      for (const reference of typed) {
        const answer = await $api<{ state: 'requested' | 'met' }>('/api/box-office/book/ask-check', { method: 'POST', body: { performanceId: o.performanceId.value, ticketTypeId: typeId, reference } })
        requested = answer.state === 'requested'
        if (requested) break
      }
      o.refusal.value = null
      sentForCheck.value = requested
      await o.refresh()
    }
    catch (e) {
      o.refusal.value = toRefusal(e)
    }
    finally {
      asking.value = false
    }
  }
  /** A check asked for before signing in, asked now the buyer is back; true when there was one. */
  async function resumeAsk(): Promise<boolean> {
    let waiting: { performanceId: string, typeId: string, counts: Record<string, number>, references: Record<string, string[]> } | null = null
    try {
      waiting = JSON.parse(sessionStorage.getItem(ASK_KEY) ?? 'null')
      sessionStorage.removeItem(ASK_KEY)
    }
    catch { /* nothing waiting */ }
    if (waiting?.performanceId !== o.performanceId.value || !viewer.value.signedIn) return false
    o.counts.value = waiting.counts
    o.references.value = waiting.references
    await askCheck(waiting.typeId)
    return true
  }
  return { mayAsk, asking, sentForCheck, askCheck, resumeAsk }
}

interface ChooseOptions {
  performanceId: Ref<string>
  data: Ref<ChoosePage | undefined>
  /** This performance's own booking page, where signing in comes back to. */
  here: Ref<string>
  refresh: () => Promise<void>
  /** The site's money, awaited by the page (Finance's useMoney). */
  money: (minor: number, currency?: string) => string
}

export function useChooseTickets(o: ChooseOptions) {
  const { t } = useT()
  const { money } = o
  const counts = ref<Record<string, number>>({})
  const refusal = ref<Refusal | null>(null)
  const chosen = computed(() => (o.data.value?.bands ?? []).flatMap(b => b.types.map(type => ({ band: b, type, quantity: counts.value[chooseKey(b.bandId, type.ticketTypeId)] ?? 0 }))).filter(c => c.quantity > 0))
  const refs = useChooseReferences(counts, refusal)
  const { forFriends, takesReferences, firstTyped, referencesOf } = refs
  const promo = useChoosePromo(o.performanceId)
  const pass = useChoosePasses(o.data, { counts, references: refs.references, chosen })
  const quantity = computed(() => chosen.value.reduce((sum, c) => sum + c.quantity, 0) + pass.passes.value.length + pass.buying.value.length + pass.swapped.value)
  // What a ticket comes to with the code typed, or else with an automatic offer, and that saving's limit for one order.
  function savingOn(bandId: string, type: ChooseType): Omit<PricedTicket, 'full'> {
    const coded = promo.promoPrice(bandId, type.ticketTypeId)
    if (coded !== undefined) return { with: coded, by: promo.promo.value!.code, most: promo.promo.value!.maxPerOrder }
    return type.offer ? { with: type.offer.amountMinor, by: type.offer.label, most: type.offer.most } : {}
  }
  const totalMinor = computed(() => estimatedTotal(chosen.value.flatMap(c => Array.from({ length: c.quantity }, () => ({ full: c.type.amountMinor, ...savingOn(c.band.bandId, c.type) })))))
  const currency = computed(() => o.data.value?.currency ?? undefined)
  // The pass and promo code boxes open by themselves for somebody who already has one in play.
  const extrasOpen = ref(pass.passes.value.length > 0 || (o.data.value?.passes.mine.length ?? 0) > 0)
  // A pass entry is a ticket a companion may come with, as a paid one is.
  const companionAlone = computed(() => chosen.value.length > 0 && !pass.passes.value.length && !pass.buying.value.length && !pass.swaps.value.length && chosen.value.every(c => c.type.needsPaidTicket))
  const tooMany = computed(() => quantity.value > (o.data.value?.maxPerOrder ?? 0))
  const atLimit = computed(() => !!o.data.value && quantity.value >= o.data.value.maxPerOrder)
  // The most of one type the steppers allow: what the visitor may have, and what is left of the order's limit.
  function mostOf(bandId: string, type: ChooseType): number {
    const most = o.data.value!.maxPerOrder
    const own = counts.value[chooseKey(bandId, type.ticketTypeId)] ?? 0
    return Math.max(own, Math.min(forFriends(type) ? most : (type.most ?? most), most - quantity.value + own))
  }
  // A price limited per person says so once the limit is reached.
  const atMost = (bandId: string, type: ChooseType) => !forFriends(type) && type.most !== undefined && type.most < (o.data.value?.maxPerOrder ?? Infinity) && (counts.value[chooseKey(bandId, type.ticketTypeId)] ?? 0) >= type.most
  const referencesMissing = computed(() => chosen.value.some(c => takesReferences(c.type) && referencesOf(c.band.bandId, c.type.ticketTypeId, c.quantity).slice(firstTyped(c.type)).filter(Boolean).length < c.quantity - firstTyped(c.type)))
  // An amount, or "free" when there is nothing to pay.
  const price = (minor: number) => (minor === 0 ? t('box-office.book.free') : money(minor, currency.value))
  // How full the house, or one part of it, is, as far as the theatre says (availability.seats-left).
  const seatsNote = (s?: ChooseSeats) => s?.state === 'limited' ? (s.seatsLeft ? t('box-office.book.seats-left', { count: s.seatsLeft }) : t('box-office.book.last-few')) : s?.sellingFast ? t('box-office.book.selling-fast') : ''
  // So is a refused pass, beside the passes.
  const passRefusal = computed(() => refusal.value?.code.startsWith('box-office.pass.') ? refusal.value : null)
  const ask = useAskCheck({ performanceId: o.performanceId, here: o.here, refresh: o.refresh, counts, references: refs.references, refusal, referenceRefusal: refs.referenceRefusal })
  return { performanceId: o.performanceId, data: o.data, here: o.here, counts, refusal, passRefusal, chosen, quantity, savingOn, totalMinor, currency, extrasOpen, companionAlone, tooMany, atLimit, mostOf, atMost, referencesMissing, price, seatsNote, ...refs, ...promo, ...pass, ...ask }
}

export type ChooseTickets = ReturnType<typeof useChooseTickets>
export const CHOOSE_TICKETS: InjectionKey<ChooseTickets> = Symbol('box-office.choose-tickets')
export const injectChooseTickets = (): ChooseTickets => inject(CHOOSE_TICKETS)!
