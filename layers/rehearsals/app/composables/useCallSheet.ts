// The printable call sheet (P6): an issued sheet's calls gathered under each local day they start on.
import type { PrintedCall, PrintedSheet } from '../../server/sheet-view'

export async function useCallSheet(productionId: () => string, number: () => string) {
  const dates = useDates()
  const fetched = await useAPI<PrintedSheet>(() => `/api/rehearsals/productions/${encodeURIComponent(productionId())}/sheets/${encodeURIComponent(number())}`, { key: `rehearsals:sheet:${productionId()}:${number()}` })
  const dayOf = (at: number) => dates.toLocal(at).slice(0, 10) // not-policy: the date part of a local date and time
  const days = computed(() => {
    const out = new Map<string, PrintedCall[]>()
    for (const c of fetched.data.value?.calls ?? []) out.set(dayOf(c.startsAt), [...out.get(dayOf(c.startsAt)) ?? [], c])
    return [...out].map(([day, calls]) => ({ day, calls }))
  })
  const planner = computed(() => {
    const d = fetched.data.value
    return d ? `/members/productions/${encodeURIComponent(d.production.slug)}?tab=rehearsals.rehearsals&week=${d.sheet.coversFrom}` : '/members'
  })
  return { ...fetched, days, planner }
}
