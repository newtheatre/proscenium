// P4 (RH-24, RH-20): four weeks of the team's availability at a time, paged across the rehearsal
// period, and the team's availability request: asked, closed and asked again.
import { parseDate, today } from '@internationalized/date'
import type { AvailabilityGrid } from '../../shared/availability-grid'

const SPAN = 28 // not-policy: four weeks fit one read of Availability's window

export function useAvailabilityGrid(productionId: () => string, period: () => { firstDate: string, lastDate: string }) {
  const dates = useDates()
  const { $api } = useNuxtApp()
  const clamp = (d: string) => d < period().firstDate ? period().firstDate : d > period().lastDate ? period().lastDate : d
  const from = ref(clamp(today(dates.zone.value).toString()))
  const shift = (days: number) => { from.value = clamp(parseDate(from.value).add({ days }).toString()) }
  const path = () => `/api/rehearsals/productions/${encodeURIComponent(productionId())}/availability`
  const grid = useAPI<AvailabilityGrid>(path, { query: { from }, lazy: true })
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

  async function act(to: 'ask' | 'close', body: Record<string, unknown> = {}): Promise<boolean> {
    refusal.value = null
    try {
      await $api(`${path()}/${to}`, { method: 'POST', body })
      await grid.refresh()
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
  }

  return {
    grid,
    from,
    refusal,
    canBack: computed(() => from.value > period().firstDate),
    canOn: computed(() => parseDate(from.value).add({ days: SPAN }).toString() <= period().lastDate),
    back: () => shift(-SPAN),
    on: () => shift(SPAN),
    ask: (dueOn: string, message: string | null) => act('ask', { dueOn, message }),
    close: () => act('close'),
  }
}
