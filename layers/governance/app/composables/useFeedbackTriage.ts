// Moving a report on from the queue (GV-11): each move is offered only from a state it may come from,
// and a report someone else moved first says so. Done and Dismiss ask first, with an optional note.
import type { DropdownMenuItem } from '@nuxt/ui'
import type { FeedbackRow } from '../../server/feedback'
import { FEEDBACK_MOVES } from '../../shared/governance'
import type { FeedbackState } from '../../shared/governance'

type Move = Exclude<FeedbackState, 'new'>
export type FeedbackClose = Extract<Move, 'done' | 'dismissed'>
const ICONS: Record<Move, string> = { acknowledged: 'i-lucide-eye', forwarded: 'i-lucide-forward', done: 'i-lucide-circle-check', dismissed: 'i-lucide-circle-x' }

export function useFeedbackTriage(done: () => unknown, forward: (report: FeedbackRow) => void, close: (report: FeedbackRow, to: FeedbackClose) => void) {
  const { t } = useT()
  const toast = useToast()
  const { act, refusal, busy } = useGovernanceAct()

  async function move(report: FeedbackRow, to: Move, extra: { forwardedRef?: string, note?: string } = {}): Promise<boolean> {
    const body = { to, ...(extra.forwardedRef ? { forwardedRef: extra.forwardedRef } : {}), ...(extra.note ? { note: extra.note } : {}) }
    const ok = await act(`/api/governance/feedback/${encodeURIComponent(report.id)}/triage`, { method: 'POST', body })
    if (!ok) return false
    toast.add({ title: t(`governance.feedback-queue.moved.${to}`), color: 'success' })
    await done()
    return true
  }

  function items(report: FeedbackRow): DropdownMenuItem[] {
    return (Object.keys(FEEDBACK_MOVES) as Move[]).filter(to => FEEDBACK_MOVES[to].includes(report.state)).map(to => ({
      label: t(`governance.feedback-queue.move.${to}`),
      icon: ICONS[to],
      onSelect: () => to === 'forwarded' ? forward(report) : to === 'acknowledged' ? move(report, to) : close(report, to),
    }))
  }
  return { items, move, refusal, busy }
}
