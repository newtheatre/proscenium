// M13 A competency (TR-50, R5): every way to hold it, with what the person already has, the words for
// each item and the nearest way's next course, which is the page's main action.
import type { Competency, Way } from '../../server/competencies'

export interface CompetencyWays { competency: Competency, held: boolean, until: number | null, heldBy: string | null, routes: Way[] }
type Item = Way['items'][number]

export function useCompetencyWays(slug: MaybeRefOrGetter<string>) {
  const { t } = useT()
  const { day, dateTime } = useDates()
  const page = useAPI<CompetencyWays>(() => `/api/training/me/competencies/${encodeURIComponent(toValue(slug))}`, { key: `training:competency:${toValue(slug)}` })

  const courseTo = (i: Item) => i.kind === 'course' ? `/members/training/courses/${encodeURIComponent(i.slug)}` : undefined
  const name = (i: Item) => i.kind === 'course' ? i.title : i.label ?? t('training.ways.recognised')
  function line(i: Item): string | undefined {
    if (i.held) return i.until ? t('training.ways.held-until', { date: day(i.until) }) : t('training.ways.held')
    if (i.kind === 'recognised') return t('training.ways.not-recorded')
    return i.nextSession ? t('training.ways.next-session', { when: dateTime(i.nextSession.startsAt) }) : undefined
  }
  const progress = (w: Way) => t('training.ways.progress', { held: w.items.filter(i => i.held).length, of: w.items.length })

  /** The nearest way's first course not yet held, when the person does not hold the competency. */
  const next = computed(() => {
    const view = page.data.value
    if (!view || view.held) return null
    const item = nearestWay(view.routes)?.items.find(i => !i.held && i.kind === 'course')
    return item?.kind === 'course' ? { label: t('training.ways.open', { course: item.title }), to: courseTo(item)! } : null
  })

  return { page, next, courseTo, name, line, progress }
}
