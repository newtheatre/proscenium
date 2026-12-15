// Inspections due (S7) in words: grouped by kind with failed and overdue first, as the server orders
// them, and each row's badge saying retest, overdue since a day, or due on one.
import type { DueList, DueRow } from '../../shared/inspections'

type Tone = 'danger' | 'warning'

export function useInspectionsDue(list: Ref<DueList | null | undefined>) {
  const { t } = useT()
  const { day } = useDates()

  function badge(d: DueRow): { label: string, tone: Tone } {
    if (d.failed || !d.nextDueOn) return { label: t('inventory.inspection.retest'), tone: 'danger' }
    if (d.nextDueOn < list.value!.today) return { label: t('inventory.inspections.overdue-since', { date: day(d.nextDueOn) }), tone: 'danger' }
    return { label: t('inventory.item.due-on', { date: day(d.nextDueOn) }), tone: 'warning' }
  }

  const groups = computed(() => {
    const l = list.value
    if (!l) return []
    return l.kinds
      .map(k => ({ ...k, dues: l.dues.filter(d => d.kindId === k.id).map(d => ({ ...d, badge: badge(d) })) }))
      .filter(g => g.dues.length)
  })
  const kindItems = computed(() => (list.value?.kinds ?? []).map(k => ({ value: k.id, label: k.name })))

  return { groups, kindItems }
}
