// "Placed on this day" (PP-04, PP-12): the day's placements and pencils of this plan in time order, the
// words each row says, what a dragged block or tray entry asks the board to do, and the day's line-up hosts (PP-18).
import type { BoardAnswer, BoardDay, BoardItem, PlaceTarget, TrayEntry } from '../../shared/board'
import type { Warning } from '../../shared/warnings'
import { useWarningWords } from './useWarningWords'
import type { Dragged } from '../utils/boardDrop'

export interface Placed { item: BoardItem, spaceId: string, space: string, title: string, hard: boolean, pencil: boolean, movable: boolean }

export function usePlacedToday(board: () => BoardAnswer | null | undefined, day: () => BoardDay | null, tray: () => TrayEntry[]) {
  const { t } = useT()
  const { time } = useDates()

  const placed = computed<Placed[]>(() => {
    const b = board()
    const d = day()
    if (!b || !d) return []
    const names = new Map(b.spaces.map(s => [s.id, s.name]))
    return b.occupancy.flatMap(o => o.items.filter(i => (i.placement || i.pencil) && i.day === d.day).map(i => ({
      item: i,
      spaceId: o.spaceId,
      space: names.get(o.spaceId) ?? '',
      title: i.placement?.title ?? i.pencil!.title,
      hard: !!i.placement?.warnings.some(w => w.hard),
      pencil: !!i.pencil,
      movable: !!i.pencil || i.kind === 'performance-draft',
    }))).sort((a, b) => a.item.from - b.item.from)
  })

  const state = (p: Placed) => p.pencil
    ? t(p.item.pencil!.option > 1 ? 'programme-planning.pencil.option' : 'programme-planning.pencil.word', { option: p.item.pencil!.option })
    : t(p.item.kind === 'performance-draft' ? 'programme-planning.placement.draft' : 'programme-planning.placement.scheduled')
  const said = useWarningWords()
  const warningWord = (w: Warning) => w.acknowledged ? t('programme-planning.warnings.acknowledged', { warning: said(w) }) : said(w)
  const words = (p: Placed) => [
    `${time(p.item.from)}–${time(p.item.to)}`, p.space, state(p),
    ...(p.item.placement?.preferMet ? [t('programme-planning.warnings.prefer-met')] : []),
    ...(p.item.lineUp.length ? [t('programme-planning.line-up.with', { acts: p.item.lineUp.map(a => a.pencil ? t('programme-planning.line-up.pencilled-act', { title: a.title }) : a.title).join(', ') })] : []),
    ...[...new Set((p.item.placement?.warnings ?? p.item.pencil?.warnings ?? []).map(warningWord))],
  ].join(' · ')

  function targetOf(dragged: Dragged): PlaceTarget | null {
    if (dragged.kind === 'entry' || dragged.kind === 'candidate') {
      const entry = tray().find(e => e.id === dragged.id)
      return entry ? { kind: entry.state === 'accepted' ? 'place' : 'pencil', entryId: entry.id, title: entry.title } : null
    }
    const p = placed.value.find(x => x.item.record.id === dragged.id) ?? null
    if (!p) return null
    const at = { title: p.title, spaceId: p.spaceId, startsAt: p.item.from }
    return p.pencil ? { kind: 'move-pencil', pencilId: dragged.id, ...at } : { kind: 'move', performanceId: dragged.id, ...at }
  }

  /** The day's performances an entry could join the line-up of, other than its own (P5). */
  function hostsFor(entryId: string): { value: string, label: string }[] {
    const b = board()
    const d = day()
    if (!b || !d) return []
    const names = new Map(b.spaces.map(s => [s.id, s.name]))
    return b.occupancy.flatMap(o => o.items
      .filter(i => i.record.type === 'core.performance' && i.day === d.day && i.placement?.entryId !== entryId && (i.placement?.title ?? i.label))
      .map(i => ({ value: i.record.id, label: [i.placement?.title ?? i.label, `${time(i.from)}–${time(i.to)}`, names.get(o.spaceId)].join(' · ') })))
  }

  return { placed, words, targetOf, hostsFor }
}
