// The repair queue (S8) in words: open faults by department, unsafe first, each saying when it came in.
import type { FaultList, FaultRow } from '../../shared/faults'

export function useFaultWords() {
  const { t } = useT()
  const { day } = useDates()
  const badge = (f: FaultRow) => f.unsafe
    ? { label: t('inventory.fault.out-of-service'), tone: 'danger' as const }
    : { label: t('inventory.fault.usable'), tone: 'neutral' as const }
  const describe = (f: FaultRow) => [f.description, t('inventory.fault.reported-on', { date: day(f.reportedAt) })].join(' · ')
  return { badge, describe }
}

export function useFaultList(list: Ref<FaultList | null | undefined>) {
  const { badge, describe } = useFaultWords()
  const groups = computed(() => (list.value?.departments ?? [])
    .map(d => ({ ...d, faults: (list.value?.faults ?? []).filter(f => f.departmentId === d.id).map(f => ({ ...f, badge: badge(f), text: describe(f) })) }))
    .filter(g => g.faults.length))
  return { groups }
}
