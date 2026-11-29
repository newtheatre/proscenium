// Acting on a meeting (GV-23, GV-29): each change is sent, then the meeting is read again. Sending the
// agenda and marking it held cannot be taken back, so both confirm first; reordering is quiet.
import type { ActionRow, MeetingItem } from '../../shared/governance'

export function useMeeting(meetingId: () => string, done: () => unknown) {
  const { t } = useT()
  const toast = useToast()
  const { confirm } = useConfirm()
  const { act, refusal, busy } = useGovernanceAct()
  const base = () => `/api/governance/meetings/${encodeURIComponent(meetingId())}`

  async function run<T extends object = { ok: true }>(path: string, options: { method: string, body: object }, said?: string): Promise<T | false> {
    const answer = await act<T>(path.startsWith('/api/') ? path : `${base()}${path}`, options)
    if (!answer) return false
    if (said) toast.add({ title: said, color: 'success' })
    await done()
    return answer
  }

  async function sendAgenda(title: string, lateReason?: string) {
    if (!lateReason && !await confirm({ verb: t('governance.meeting-record.send-agenda'), thing: title, consequence: t('governance.meeting-record.send-agenda-consequence'), tone: 'primary' })) return false
    return run('/agenda', { method: 'POST', body: { lateReason: lateReason ?? null } }, t('governance.meeting-record.agenda-sent'))
  }
  async function markHeld(title: string) {
    if (!await confirm({ verb: t('governance.meeting-record.mark-held'), thing: title, consequence: t('governance.meeting-record.mark-held-consequence'), tone: 'primary' })) return false
    return run<{ minutesDocumentId: string }>('/held', { method: 'POST', body: {} }, t('governance.meeting-record.held-done'))
  }
  const cancel = (reason: string) => run('/cancel', { method: 'POST', body: { reason } }, t('governance.meeting-record.cancelled-done'))
  const apologies = (value: boolean) => run('/apologies', { method: 'POST', body: { apologies: value } }, t(value ? 'governance.meeting-record.apologies-sent' : 'governance.meeting-record.apologies-withdrawn'))
  const mark = (accountId: string, status: string) => run('/attendance', { method: 'PUT', body: { accountId, status } })
  const addAttendee = (accountId: string) => run('/attendees', { method: 'POST', body: { accountId } }, t('governance.attendance.added'))

  /** Moves an item to a new place, sending the whole order so a stale screen is refused. */
  function move(items: MeetingItem[], item: MeetingItem, to: number) {
    const ids = items.map(i => i.id).filter(id => id !== item.id)
    ids.splice(to, 0, item.id)
    return run('/items/order', { method: 'PUT', body: { ids } })
  }
  async function removeItem(item: MeetingItem) {
    if (!await confirm({ verb: t('governance.agenda.remove'), thing: item.title, consequence: t('governance.agenda.remove-consequence') })) return false
    return run(`/items/${encodeURIComponent(item.id)}`, { method: 'DELETE', body: {} }, t('governance.agenda.removed'))
  }
  async function closeAction(action: ActionRow, state: 'done' | 'dropped') {
    if (state === 'dropped' && !await confirm({ verb: t('governance.actions-list.drop'), thing: action.words, consequence: t('governance.actions-list.drop-consequence') })) return false
    return run(`/api/governance/actions/${encodeURIComponent(action.id)}/close`, { method: 'POST', body: { state, note: null } }, t(`governance.actions-list.closed.${state}`))
  }

  return { sendAgenda, markHeld, cancel, apologies, mark, addAttendee, move, removeItem, closeAction, refusal, busy }
}
