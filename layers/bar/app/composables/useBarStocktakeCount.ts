// Counting a stocktake (S10): what is typed, by line, saved a moment after it is typed so nothing is
// lost on a reload and what was expected is read when the line was counted.

export type StocktakeState = 'counting' | 'submitted' | 'approved' | 'abandoned'
export interface StocktakeLine { id: string, stockItemId: string, name: string, baseUnit: StockUnit, countUnitSize: number, packSize: number, packName: string, weighable: boolean, fullWeightG: number | null, emptyWeightG: number | null, counted: number | null, expected: number | null, level: number | null, varianceValueMinor: number | null, reasonTermId: string | null }
/** For an item with weights, the count is of the full ones and the weight is of the open one; the two are added. */
export interface CountEntry { count: number | null, weighed: number | null }

const SAVE_AFTER_MS = 800 // not-policy: a pause in typing
type Change = { lineId: string, weighedG: number, fullUnits: number } | { lineId: string, counted: number | null }

/** What is left in an open one from its weight, in base units, never below nought. */
function leftByWeight(l: StocktakeLine, grams: number): number {
  if (l.fullWeightG === null || l.emptyWeightG === null) return 0
  return Math.max(0, (grams - l.emptyWeightG) / (l.fullWeightG - l.emptyWeightG) * l.countUnitSize)
}

/** The lines as typed: in base units, and as people read them. */
function useCountWords(entries: Ref<Record<string, CountEntry>>) {
  const { t } = useT()
  const { number, base, counted: countedText, amount } = useStockAmounts()
  /** The line's count in base units as typed, or null while nothing is typed. */
  function worked(l: StocktakeLine): number | null {
    const e = entries.value[l.id]
    if (!e) return null
    if (e.weighed !== null && l.weighable) return Math.round((e.count ?? 0) * l.countUnitSize + leftByWeight(l, e.weighed))
    return e.count === null ? null : Math.round(e.count * l.countUnitSize)
  }
  /** "2 full + 350 ml open = 2.5 bottles", or the count as it will be recorded. */
  function workedText(l: StocktakeLine): string {
    const total = worked(l)
    if (total === null) return ''
    const e = entries.value[l.id]!
    if (e.weighed !== null && l.weighable)
      return t('bar.screens.stocktakes.worked', { full: number(e.count ?? 0), open: base(l, Math.round(leftByWeight(l, e.weighed))), total: countedText(l, total / l.countUnitSize) })
    return amount(l, total)
  }
  function changeOf(l: StocktakeLine): Change {
    const e = entries.value[l.id]!
    if (e.weighed !== null && l.weighable) return { lineId: l.id, weighedG: Math.round(e.weighed), fullUnits: e.count ?? 0 }
    return { lineId: l.id, counted: e.count === null ? null : Math.round(e.count * l.countUnitSize) }
  }
  return { worked, workedText, changeOf }
}

interface CountOptions {
  lines: () => StocktakeLine[] | undefined
  counting: () => boolean
  /** Sends the changed lines; a refusal it throws is the page's to show. */
  send: (changes: Change[]) => Promise<void>
}

export function useBarStocktakeCount(o: CountOptions) {
  const entries = ref<Record<string, CountEntry>>({})
  // What was last saved of each line, so only a line that changed is sent.
  const saved = ref<Record<string, string>>({})
  const signature = (e: CountEntry | undefined) => JSON.stringify(e ?? null)
  watch(o.lines, (lines) => {
    if (!lines) return
    const fresh: Record<string, CountEntry> = Object.fromEntries(lines.map(l => [l.id, { count: l.counted === null ? null : l.counted / l.countUnitSize, weighed: null }]))
    saved.value = Object.fromEntries(Object.entries(fresh).map(([lineId, e]) => [lineId, signature(e)]))
    entries.value = fresh
  }, { immediate: true })
  const words = useCountWords(entries)
  const counted = computed(() => (o.lines() ?? []).filter(l => words.worked(l) !== null).length)

  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  const saving = ref(0)
  async function flush(lineIds: string[]) {
    const lines = (o.lines() ?? []).filter(l => lineIds.includes(l.id) && signature(entries.value[l.id]) !== saved.value[l.id])
    if (!lines.length || !o.counting()) return
    const sent = Object.fromEntries(lines.map(l => [l.id, signature(entries.value[l.id])]))
    saving.value++
    try {
      await o.send(lines.map(words.changeOf))
      Object.assign(saved.value, sent)
    }
    finally {
      saving.value--
    }
  }
  function schedule(lineId: string) {
    clearTimeout(timers.get(lineId))
    timers.set(lineId, setTimeout(() => {
      timers.delete(lineId)
      flush([lineId]).catch(() => {})
    }, SAVE_AFTER_MS))
  }
  watch(entries, (now) => {
    for (const [lineId, e] of Object.entries(now)) if (signature(e) !== saved.value[lineId]) schedule(lineId)
  }, { deep: true })
  /** Sends whatever is waiting, at once. */
  async function flushAll() {
    for (const timer of timers.values()) clearTimeout(timer)
    timers.clear()
    await flush(Object.keys(entries.value))
  }
  // A line being taken out of the count: its waiting save is dropped, and once it is out, what was
  // typed for it is not sent again.
  function hold(lineId: string) {
    clearTimeout(timers.get(lineId))
    timers.delete(lineId)
  }
  const markSaved = (lineId: string) => { saved.value[lineId] = signature(entries.value[lineId]) }
  onBeforeUnmount(() => void flushAll().catch(() => {}))
  return { entries, counted, saving, workedText: words.workedText, flushAll, hold, markSaved }
}
