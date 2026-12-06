// The board's menus (screen 3; PP-04, PP-07, PP-12, W11): what a tray entry, a placed row and a warning
// offer, by what the viewer may do. Each item opens a dialogue the page owns or makes one of the board's writes.
import type { DropdownMenuItem } from '@nuxt/ui'
import type { PlaceTarget, TrayEntry } from '../../shared/board'
import { canAcknowledge } from '../../shared/warnings'
import type { Warning } from '../../shared/warnings'
import type { Placed } from './usePlacedToday'
import type { usePlanBoard } from './usePlanBoard'
import { useWarningWords } from './useWarningWords'

export interface Joining { id: string, title: string, host?: string, pencil?: boolean }
export interface Weighing { key: string, warning: string, title: string }

interface BoardMenus {
  may: () => { manage: boolean, manageEntries: boolean } | undefined
  hasSlots: () => boolean
  writes: Pick<ReturnType<typeof usePlanBoard>, 'decide' | 'remove' | 'rubOut' | 'leave' | 'send'>
  place: (to: PlaceTarget) => void
  toSlot: (entry: TrayEntry) => void
  join: (entry: Joining) => void
  weigh: (warning: Weighing) => void
}

export function useBoardMenus({ may, hasSlots, writes, place, toSlot, join, weigh }: BoardMenus) {
  const { t } = useT()
  const warningWords = useWarningWords()
  const { decide, remove, rubOut, leave, send } = writes

  function decisions(e: TrayEntry): DropdownMenuItem[] {
    const withdraw = { label: t('programme-planning.decide.withdraw'), icon: 'i-lucide-undo-2', onSelect: () => decide(e, 'withdraw') }
    if (e.state === 'accepted') {
      return [
        { label: t('programme-planning.placement.place'), icon: 'i-lucide-calendar-plus', onSelect: () => place({ kind: 'place', entryId: e.id, title: e.title }) },
        ...(hasSlots() ? [{ label: t('programme-planning.slot.place-in'), icon: 'i-lucide-calendar-range', onSelect: () => toSlot(e) }] : []),
        { label: t('programme-planning.line-up.open'), icon: 'i-lucide-list-ordered', onSelect: () => join({ id: e.id, title: e.title }) },
        withdraw,
      ]
    }
    return [
      { label: t('programme-planning.pencil.add'), icon: 'i-lucide-pencil', onSelect: () => place({ kind: 'pencil', entryId: e.id, title: e.title }) },
      ...(hasSlots() ? [{ label: t('programme-planning.slot.pencil-in'), icon: 'i-lucide-calendar-range', onSelect: () => toSlot(e) }] : []),
      { label: t('programme-planning.line-up.pencil-open'), icon: 'i-lucide-list-plus', onSelect: () => join({ id: e.id, title: e.title, pencil: true }) },
      { label: t('programme-planning.decide.accept'), icon: 'i-lucide-circle-check', onSelect: () => decide(e, 'accept') },
      { label: t('programme-planning.decide.decline'), icon: 'i-lucide-circle-x', onSelect: () => decide(e, 'decline') },
      withdraw,
    ]
  }
  function entryActions(e: TrayEntry): DropdownMenuItem[] {
    const opening = { label: t('programme-planning.entry-page.open'), icon: 'i-lucide-file-text', to: `/console/programme/entries/${e.id}` }
    return may()?.manageEntries ? [opening, ...decisions(e)] : [opening]
  }

  function moves(p: Placed): DropdownMenuItem[] {
    const at = { title: p.title, spaceId: p.spaceId, startsAt: p.item.from }
    return p.pencil
      ? [
          { label: t('programme-planning.placement.move'), icon: 'i-lucide-move', onSelect: () => place({ kind: 'move-pencil', pencilId: p.item.record.id, ...at }) },
          { label: t('programme-planning.pencil.remove'), icon: 'i-lucide-eraser', color: 'error' as const, onSelect: () => rubOut({ id: p.item.record.id, title: p.title }) },
        ]
      : [
          { label: t('programme-planning.placement.move'), icon: 'i-lucide-move', onSelect: () => place({ kind: 'move', performanceId: p.item.record.id, ...at }) },
          { label: t('programme-planning.placement.remove'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => remove({ id: p.item.record.id, title: p.title }) },
        ]
  }
  // W11: a soft warning can be acknowledged once weighed, or the acknowledgement withdrawn; a pencil's are notes.
  function acknowledging(w: Warning, title: string): DropdownMenuItem[] {
    if (!may()?.manage || w.note || !canAcknowledge(w.kind)) return []
    const warning = warningWords(w)
    return [w.acknowledged
      ? { label: t('programme-planning.acknowledge.withdraw', { warning }), icon: 'i-lucide-rotate-ccw', onSelect: () => send('/acknowledgements', 'POST', { key: w.key, withdraw: true }, t('programme-planning.acknowledge.withdrawn', { warning, title })) }
      : { label: t('programme-planning.acknowledge.open', { warning }), icon: 'i-lucide-check-check', onSelect: () => weigh({ key: w.key, warning, title }) }]
  }
  function placedActions(p: Placed): DropdownMenuItem[] {
    if (!may()?.manage) return []
    const acts = p.item.lineUp.map(a => a.pencil
      ? { label: t('programme-planning.line-up.rub-out', { title: a.title }), icon: 'i-lucide-eraser', onSelect: () => rubOut({ id: a.itemId, title: a.title }) }
      : { label: t('programme-planning.line-up.remove', { title: a.title }), icon: 'i-lucide-list-x', onSelect: () => leave(a) })
    return [...(p.movable ? moves(p) : []), ...acts, ...(p.item.placement?.warnings ?? []).flatMap(w => acknowledging(w, p.title))]
  }

  return { entryActions, placedActions, acknowledging }
}
