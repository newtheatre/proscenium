// The till's walk-up counter (till proposal, 17 November): how many of each kind of ticket for one
// performance, and who each member or holder ticket is for. Shared with its parts by injection.
import type { ComputedRef, InjectionKey } from 'vue'
import type { Holder } from '../components/BoxOfficeHolderPicker.vue'
import { typesInSeveralSections } from '../../shared/sections'

export interface TillRow { bandId: string, band: string, ticketTypeId: string, ticketType: string, amountMinor: number, free: number, reference?: { label: string, field?: string, noun?: string, shape: string }, holder?: true, companion?: true }
export interface TillPerformance { performanceId: string, title: string, startsAt: number, state: string, currency: string | null, rows: TillRow[] }
export interface TillBand { bandId: string, band: string, free: number, rows: TillRow[] }
export interface TillSaleLine { bandId: string, ticketTypeId: string, quantity: number, references?: string[], holders?: string[] }

export const tillKey = (row: { bandId: string, ticketTypeId: string }) => `${row.bandId} ${row.ticketTypeId}`

/** The parts of the house, each with its seats left: `extra` adds a staff hold's places. */
function bandsOf(rows: TillRow[], extra: (bandId: string) => number): TillBand[] {
  const out: TillBand[] = []
  for (const row of rows) {
    const band = out.find(b => b.bandId === row.bandId)
    if (band) band.rows.push(row)
    else out.push({ bandId: row.bandId, band: row.band, free: row.free + extra(row.bandId), rows: [row] })
  }
  return out
}

/** The sale's tickets by kind, whatever their section, at the dearest price of each. */
function kindsIn(rows: TillRow[], count: (row: TillRow) => number) {
  const out: { ticketTypeId: string, name: string, amountMinor: number, quantity: number }[] = []
  for (const row of rows) {
    const n = count(row)
    if (!n) continue
    const kind = out.find(k => k.ticketTypeId === row.ticketTypeId)
    if (kind) {
      kind.quantity += n
      kind.amountMinor = Math.max(kind.amountMinor, row.amountMinor)
    }
    else out.push({ ticketTypeId: row.ticketTypeId, name: row.ticketType, amountMinor: row.amountMinor, quantity: n })
  }
  return out
}

/** One row as the sale sends it: a reference typed wins over a holder picked for the same ticket. */
function lineOf(r: TillRow, quantity: number, references: string[] = [], holders: (Holder | undefined)[] = []): TillSaleLine {
  if (!r.holder) return { bandId: r.bandId, ticketTypeId: r.ticketTypeId, quantity }
  const typed = Array.from({ length: quantity }, (_, n) => references[n]?.trim() ?? '')
  const named = Array.from({ length: quantity }, (_, n) => (typed[n] ? '' : holders[n]?.accountId ?? ''))
  return { bandId: r.bandId, ticketTypeId: r.ticketTypeId, quantity, ...(typed.some(Boolean) ? { references: typed } : {}), ...(named.some(Boolean) ? { holders: named } : {}) }
}

export function useTillCounter(performance: ComputedRef<TillPerformance | undefined>, extra: (bandId: string) => number) {
  const { t } = useT()
  const rows = computed(() => performance.value?.rows ?? [])
  const quantities = ref<Record<string, number>>({})
  // A member's references typed, and who each ticket of a member or holder price is for (Matt, 17 November).
  const references = ref<Record<string, string[]>>({})
  const holders = ref<Record<string, (Holder | undefined)[]>>({})
  const lastAdded = ref<string | null>(null)
  // Keys the pickers afresh when a ticket comes off, so a half-finished answer stays with its ticket.
  const removed = ref(0)
  const count = (row: TillRow) => quantities.value[tillKey(row)] ?? 0

  const bands = computed(() => bandsOf(rows.value, extra))
  /** The seats in a part of the house already in this sale. */
  const takenIn = (bandId: string) => rows.value.filter(r => r.bandId === bandId).reduce((n, r) => n + count(r), 0)
  const naming = computed(() => rows.value.filter(r => r.holder && count(r) > 0))
  // A ticket is named by its type, with its section only where the type is sold in more than one.
  const severalSections = computed(() => typesInSeveralSections(rows.value))
  const rowLabel = (row: TillRow) => (severalSections.value.has(row.ticketTypeId) ? t('box-office.screens.panel.sold.line', { band: row.band, type: row.ticketType }) : row.ticketType)

  function setQuantity(row: TillRow, value: number) {
    const n = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0
    const { [tillKey(row)]: _, ...others } = quantities.value
    quantities.value = n > 0 ? { ...others, [tillKey(row)]: n } : others
  }
  function addOne(row: TillRow) {
    if (takenIn(row.bandId) >= row.free + extra(row.bandId)) return
    setQuantity(row, count(row) + 1)
    lastAdded.value = tillKey(row)
  }
  function lessOne(row: TillRow) {
    const n = count(row) - 1
    setQuantity(row, n)
    if (n <= 0 && lastAdded.value === tillKey(row)) lastAdded.value = null
  }
  function takeOne(row: TillRow) {
    // Who the last ticket was for goes with it.
    const n = count(row) - 1
    for (const list of [holders.value[tillKey(row)], references.value[tillKey(row)]]) if (list && list.length > n) list.splice(Math.max(n, 0))
    lessOne(row)
  }
  /** One ticket waiting to be named comes off, and who the later ones are for moves up with them. */
  function removeAt(row: TillRow, index: number) {
    removed.value++
    for (const list of [holders.value[tillKey(row)], references.value[tillKey(row)]]) if (list && list.length > index) list.splice(index, 1)
    lessOne(row)
  }
  function setReference(row: TillRow, n: number, value: string) {
    const list = [...(references.value[tillKey(row)] ?? [])]
    list[n] = value
    references.value = { ...references.value, [tillKey(row)]: list }
  }
  function setHolder(row: TillRow, n: number, value: Holder | undefined) {
    const list = [...(holders.value[tillKey(row)] ?? [])]
    list[n] = value
    holders.value = { ...holders.value, [tillKey(row)]: list }
  }
  /** How many of a row's tickets still need their holder named, or a reference typed. */
  function unnamed(row: TillRow): number {
    if (!row.holder) return 0
    return Array.from({ length: count(row) }, (_, n) => !holders.value[tillKey(row)]?.[n] && !references.value[tillKey(row)]?.[n]?.trim()).filter(Boolean).length
  }

  // The sale's tickets by kind, for the offer to swap one for a pass; and taking one out when it is.
  const saleTickets = computed(() => kindsIn(rows.value, count))
  function swapTicket(ticketTypeId: string) {
    const row = [...rows.value].reverse().find(r => r.ticketTypeId === ticketTypeId && count(r) > 0)
    if (row) takeOne(row)
  }

  /** The rows in the sale: a member or holder ticket joins once every ticket is named. */
  const saleRows = () => rows.value.filter(r => count(r) > 0 && !unnamed(r))
  const saleLines = (): TillSaleLine[] => saleRows().map(r => lineOf(r, count(r), references.value[tillKey(r)], holders.value[tillKey(r)]))
  function empty() {
    if (Object.keys(quantities.value).length) quantities.value = {}
    if (Object.keys(references.value).length) references.value = {}
    if (Object.keys(holders.value).length) holders.value = {}
  }
  /** A sale handed back after a reload: who each ticket was for is kept by account, not by name. */
  function restoreLines(lines: TillSaleLine[]) {
    quantities.value = Object.fromEntries(lines.map(l => [tillKey(l), l.quantity]))
    references.value = Object.fromEntries(lines.filter(l => l.references).map(l => [tillKey(l), l.references!]))
    holders.value = Object.fromEntries(lines.filter(l => l.holders).map(l => [tillKey(l), l.holders!.map(id => (id ? { accountId: id, label: t('box-office.screens.panel.holder.restored'), byHand: false } : undefined))]))
  }

  return { quantities, references, holders, lastAdded, removed, bands, takenIn, naming, rowLabel, addOne, takeOne, removeAt, setReference, setHolder, unnamed, saleTickets, swapTicket, saleRows, saleLines, empty, restoreLines }
}

export type TillCounter = ReturnType<typeof useTillCounter>
export const TILL_COUNTER: InjectionKey<TillCounter> = Symbol('box-office.till-counter')
export const injectTillCounter = (): TillCounter => inject(TILL_COUNTER)!
