// Linked tills (linked tills proposal, 19 November 2026): every device signed in to the seller's account
// with the till open shares one sale, passed between them as it changes (useRealtime, device.payments.till).
// Money is not passed this way: each device reads the payment from the server.
import type { ReceiptGroup } from '../../shared/till'
import type { TillBasket } from './usePaymentsTillBasket'
import { plain, TILL_TOAST, type TillSale } from './usePaymentsTillSale'
import type { TillSplit } from './usePaymentsTillSplit'

export interface SharedSale { rev: number, by: string, /** The tab on that device: one browser's tabs share its device id. */ page?: string, inputs: Record<string, unknown>, pricing: { codes: string[], staff: { promotionId: string, label: string, reason?: string }[] }, sale: { intentId: string, by: string, page?: string, held: ReceiptGroup[], splitting: boolean } | null }
interface TillLink { grant: string, name: string, expiresAt: number }
export interface TillLinkOptions { sale: TillSale, basket: TillBasket, split: TillSplit }

const SOLO_KEY = 'payments.till.solo'
// Someone else's till, joined with the code their device showed (server/till-link): this device shares
// their sale in place of its own account's, until it leaves or the pass runs out.
const LINK_KEY = 'payments.till.link'
const SHARE_AFTER = 150 // not-policy: a pause so one press is one message
const NOT_IN_SYNC_AFTER = 4000 // not-policy: a dropped socket is usually back sooner than this
/** What a sale holds, without who said it or when: two devices with the same have nothing to pass on. */
const contentOf = (s: SharedSale) => JSON.stringify([s.inputs, s.pricing, s.sale?.intentId ?? null, s.sale?.splitting ?? false])
const holds = (s: SharedSale) => Object.keys(s.inputs).length > 0 || !!s.sale
// A sale sent before tabs were told apart names no tab: it is taken as this tab's own.
const isHere = (from: { by: string, page?: string }, device: string, page: string) => from.by === device && (from.page ?? page) === page
function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  }
  catch { /* storage refused: it lasts until the page is closed */ }
}

/** The room this device's till is in: its own account's, or the one it joined, and who else is there. */
function useTillRoom(o: TillLinkOptions, heard: (theirs: SharedSale | null, meta: { from: string | null, kept: boolean }) => void) {
  const { t } = useT()
  const solo = ref(false)
  const page = crypto.randomUUID()
  const joined = ref<TillLink | null>(null)
  const grant = computed(() => joined.value?.grant ?? null)
  // Before the socket is opened, so a joined device goes straight to the till it joined.
  onMounted(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(LINK_KEY) ?? 'null') as TillLink | null
      if (kept && kept.expiresAt > Date.now()) joined.value = kept
      else if (kept) localStorage.removeItem(LINK_KEY)
    }
    catch { /* nothing kept */ }
  })
  const link = useRealtime('device.payments.till', (data, meta) => heard(data as SharedSale | null, meta), { grant })
  // The till it joined is another person's session, whose news comes in their room.
  useRealtime('payments.session', () => { if (joined.value && o.sale.sale.value && !o.sale.taking.value) void o.sale.check().catch(() => {}) }, { grant })
  const others = computed(() => link.devices.value.filter(d => d.id !== link.deviceId()))
  const linked = computed(() => !solo.value && link.connected.value && others.value.length > 0)
  const nameOf = (id: string | null) => id === link.deviceId() ? t('payments.screens.till.linked.another-tab') : link.devices.value.find(d => d.id === id)?.name ?? t('payments.screens.till.linked.another-device')
  const syncLabel = computed(() => {
    if (solo.value) return t('payments.screens.till.linked.button-solo')
    if (!others.value.length) return t('payments.screens.till.linked.button-alone')
    return others.value.length === 1 ? t('payments.screens.till.linked.button-linked', { name: others.value[0]!.name }) : t('payments.screens.till.linked.button-linked-many', { count: others.value.length })
  })
  /** Whether a sale, or the payment in it, came from this tab. */
  const here = (from: { by: string, page?: string }) => isHere(from, link.deviceId(), page)
  return { link, page, here, solo, joined, others, linked, nameOf, syncLabel }
}
type TillRoom = ReturnType<typeof useTillRoom>

/** Passing this device's sale to the room, and taking up what the room passes back. */
function useTillShare(o: TillLinkOptions, room: TillRoom) {
  const { sale, saleBy, finished } = o.sale
  const { filled, pricing, held, panels, inputs } = o.basket
  const { link, solo } = room
  /** Another device's sale that arrived while this one had items too: the seller says which to keep. */
  const clash = ref<SharedSale | null>(null)
  const sync = { rev: 0, applying: false, lastShared: '' }
  // The tab taking the payment, where saleBy names this device but another of its tabs.
  let salePage: string | undefined
  let sharing: ReturnType<typeof setTimeout> | undefined
  function snapshot(): SharedSale {
    return JSON.parse(JSON.stringify({
      rev: sync.rev,
      by: link.deviceId(),
      page: room.page,
      inputs: Object.fromEntries(filled.value.map(f => [f.basket, f.input])),
      pricing: { codes: pricing.codes, staff: pricing.staff },
      sale: sale.value ? { intentId: sale.value.intentId, by: saleBy.value ?? link.deviceId(), page: saleBy.value ? salePage : room.page, held: plain(held.value ?? []), splitting: o.split.splitting.value } : null,
    })) as SharedSale
  }
  function share() {
    if (solo.value || sync.applying || !link.connected.value) return
    const mine = snapshot()
    if (contentOf(mine) === sync.lastShared) return
    mine.rev = ++sync.rev
    sync.lastShared = contentOf(mine)
    link.send(mine, { keep: true })
  }
  watch([filled, () => JSON.stringify(pricing), () => sale.value?.intentId ?? null, o.split.splitting], () => {
    if (sync.applying || solo.value) return
    clearTimeout(sharing)
    sharing = setTimeout(share, SHARE_AFTER)
  }, { deep: true })
  async function applyInputs(theirs: SharedSale) {
    sync.applying = true
    try {
      for (const p of panels.value) {
        const value = theirs.inputs[p.id] ?? null
        if (JSON.stringify(inputs[p.id] ?? null) !== JSON.stringify(value)) inputs[p.id] = value
      }
      pricing.codes = [...theirs.pricing.codes]
      pricing.staff = [...theirs.pricing.staff]
      await nextTick()
    }
    finally {
      sync.applying = false
    }
  }
  async function adopt(theirs: SharedSale) {
    clash.value = null
    // The room still holds a sale this device has just finished, such as on return from SumUp.
    if (theirs.sale && theirs.sale.intentId === finished.value?.intentId) {
      sync.rev = Math.max(sync.rev, theirs.rev)
      sync.lastShared = ''
      return share()
    }
    sync.rev = theirs.rev
    sync.lastShared = contentOf(theirs)
    // The payment ended on the other device: the server says how, before the panels are emptied.
    if (sale.value && theirs.sale?.intentId !== sale.value.intentId) {
      await o.sale.check().catch(() => {})
      if (sale.value) o.sale.reset()
    }
    await applyInputs(theirs)
    if (theirs.sale && sale.value?.intentId !== theirs.sale.intentId) {
      const mine = room.here(theirs.sale)
      saleBy.value = mine ? null : theirs.sale.by
      salePage = mine ? undefined : theirs.sale.page
      held.value = theirs.sale.held
      o.split.splitting.value = theirs.sale.splitting
      await o.sale.resume(theirs.sale.intentId, 'linked')
    }
  }
  return { clash, sync, snapshot, share, adopt, stopSharing: () => clearTimeout(sharing) }
}
type TillShare = ReturnType<typeof useTillShare>

/** What the room says: what it kept for this device on arrival, or a newer sale from another device. */
function useTillHeard(o: TillLinkOptions, room: TillRoom, s: TillShare) {
  /** What the room kept, against what this device holds: true when there is nothing to adopt. */
  function settled(theirs: SharedSale): boolean {
    const mine = s.snapshot()
    if (contentOf(mine) === contentOf(theirs)) {
      s.sync.rev = Math.max(s.sync.rev, theirs.rev)
      s.sync.lastShared = contentOf(theirs)
      return true
    }
    if (!holds(theirs)) {
      s.sync.rev = Math.max(s.sync.rev, theirs.rev)
      s.sync.lastShared = ''
      s.share()
      return true
    }
    // Both have something, and a payment cannot be set aside: the seller chooses.
    if (holds(mine) && !room.here(theirs) && !theirs.sale && !o.sale.sale.value) {
      s.clash.value = theirs
      return true
    }
    return !!o.sale.sale.value
  }
  async function heard(theirs: SharedSale | null, meta: { from: string | null, kept: boolean }) {
    if (room.solo.value) return
    if (!theirs) {
      // The room keeps nothing: what this device holds becomes the linked sale.
      if (meta.kept) {
        s.sync.lastShared = ''
        s.share()
      }
      return
    }
    if (meta.kept) {
      if (settled(theirs)) return
    }
    else if (theirs.rev < s.sync.rev || (theirs.rev === s.sync.rev && `${theirs.by} ${theirs.page ?? ''}` <= `${room.link.deviceId()} ${room.page}`)) {
      return
    }
    await s.adopt(theirs)
  }
  function keepMine() {
    if (!s.clash.value) return
    s.sync.rev = Math.max(s.sync.rev, s.clash.value.rev)
    s.clash.value = null
    s.sync.lastShared = ''
    s.share()
  }
  const keepTheirs = () => { if (s.clash.value) void s.adopt(s.clash.value) }
  return { heard, keepMine, keepTheirs }
}

/** Leaving the linked sale, linking again, and joining or leaving another person's till. */
function useTillLinkControls(o: TillLinkOptions, room: TillRoom, s: TillShare) {
  const { $api } = useNuxtApp()
  const { t } = useT()
  const toast = useToast()
  const { toRefusal } = useRefusal()
  const route = useRoute()
  const router = useRouter()
  const { sale, saleBy } = o.sale
  const { link, solo, joined, others, linked } = room
  // Whether there was anyone to leave: a device alone in the room keeps what it has.
  const linkedBefore = () => link.connected.value && others.value.length > 0
  /** This device becomes its own till. The sale stays with the others, unless this device is taking the payment. */
  function disconnect() {
    solo.value = true
    s.clash.value = null
    store(SOLO_KEY, '1')
    if (!linkedBefore()) return
    if (sale.value && !saleBy.value) return
    if (sale.value) o.sale.reset()
    o.basket.emptyPanels()
  }
  function linkAgain() {
    solo.value = false
    store(SOLO_KEY, null)
    s.sync.lastShared = ''
    link.ask()
  }
  onMounted(() => {
    try { solo.value = localStorage.getItem(SOLO_KEY) === '1' }
    catch { /* storage refused: linked, as a new device is */ }
  })
  /** The sale is now another room's: what this device holds waits for what that room keeps. */
  function changedRoom() {
    s.stopSharing()
    s.clash.value = null
    s.sync.rev = 0
    s.sync.lastShared = contentOf(s.snapshot())
  }
  async function joinTill(code: string): Promise<string | null> {
    try {
      const now = await $api<TillLink>('/api/payments/till/link', { method: 'POST', body: { code } })
      changedRoom()
      joined.value = now
      solo.value = false
      try {
        localStorage.setItem(LINK_KEY, JSON.stringify(now))
        localStorage.removeItem(SOLO_KEY)
      }
      catch { /* storage refused: the link lasts until the page is closed */ }
      toast.add({ id: TILL_TOAST, title: t('payments.screens.till.linked.joined', { name: now.name }), color: 'success' })
      return null
    }
    catch (e) {
      return toRefusal(e).reason
    }
  }
  /** Back to this account's own till. The sale stays with the till it left, unless this device is taking the payment. */
  function leaveTill() {
    if (!joined.value) return
    if (linked.value && !(sale.value && !saleBy.value)) {
      if (sale.value) o.sale.reset()
      o.basket.emptyPanels()
    }
    changedRoom()
    joined.value = null
    store(LINK_KEY, null)
  }
  // The pass ran out, or was refused: the device is its own account's till again.
  watch(link.refused, (no) => {
    if (!no || !joined.value) return
    const name = joined.value.name
    leaveTill()
    toast.add({ id: TILL_TOAST, title: t('payments.screens.till.linked.ended', { name }), color: 'warning' })
  })
  // Scanned from another till's code: the address carries it once.
  onMounted(() => {
    const { link: code, ...rest } = route.query
    if (typeof code !== 'string') return
    void router.replace({ query: rest })
    if (!/^\d{6}$/.test(code)) return
    void joinTill(code).then((wrong) => { if (wrong) toast.add({ id: TILL_TOAST, title: wrong, color: 'error' }) })
  })
  return { disconnect, linkAgain, joinTill, leaveTill }
}

// Not in sync: a device that was sharing a sale and has lost the others holds what it has, so two
// baskets do not grow apart unseen, until it is back or the seller carries on separately.
function useTillAdrift(room: TillRoom) {
  const { link, solo, others } = room
  const wasLinked = ref(false)
  const adrift = ref(false)
  let drifting: ReturnType<typeof setTimeout> | undefined
  watch([link.connected, others, solo], () => {
    if (link.connected.value) wasLinked.value = !solo.value && others.value.length > 0
    const lost = wasLinked.value && !solo.value && !link.connected.value
    if (!lost) {
      clearTimeout(drifting)
      drifting = undefined
      adrift.value = false
    }
    else if (!drifting) {
      drifting = setTimeout(() => { adrift.value = true }, NOT_IN_SYNC_AFTER)
    }
  })
  onBeforeUnmount(() => clearTimeout(drifting))
  function carryOn() {
    solo.value = true
    wasLinked.value = false
    store(SOLO_KEY, '1')
  }
  return { adrift, carryOn }
}

export function usePaymentsTillLink(o: TillLinkOptions) {
  const room = useTillRoom(o, (theirs, meta) => { void heard(theirs, meta) })
  const s = useTillShare(o, room)
  const { heard, keepMine, keepTheirs } = useTillHeard(o, room, s)
  return { ...room, clash: s.clash, adopt: s.adopt, keepMine, keepTheirs, ...useTillLinkControls(o, room, s), ...useTillAdrift(room) }
}

export type TillLinked = ReturnType<typeof usePaymentsTillLink>
