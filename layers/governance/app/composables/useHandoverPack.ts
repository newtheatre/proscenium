// Acting on a handover pack (GV-13, GV-14): each change is sent, then the pack is read again. Marking
// it ready freezes the sections, and receiving ends the outgoing holder's notes, so both confirm first.
import type { PackNote } from '../../server/handover/detail'

export function useHandoverPack(packId: () => string, done: () => unknown) {
  const { t } = useT()
  const toast = useToast()
  const { confirm } = useConfirm()
  const { act, refusal, busy } = useGovernanceAct()
  const base = () => `/api/governance/handover/${encodeURIComponent(packId())}`

  async function run(path: string, options: { method: string, body: object }, said?: string): Promise<boolean> {
    if (!await act(`${base()}${path}`, options)) return false
    if (said) toast.add({ title: said, color: 'success' })
    await done()
    return true
  }

  const tick = (itemId: string, value: boolean) => run(`/items/${encodeURIComponent(itemId)}/tick`, { method: 'POST', body: { done: value } })
  const addItem = (text: string) => run('/items', { method: 'POST', body: { text } })
  const saveNote = (note: Pick<PackNote, 'heading' | 'body'> & { id?: string }) => note.id
    ? run(`/notes/${encodeURIComponent(note.id)}`, { method: 'PATCH', body: { heading: note.heading, body: note.body } }, t('governance.handover-record.note-saved'))
    : run('/notes', { method: 'POST', body: { heading: note.heading, body: note.body } }, t('governance.handover-record.note-added'))

  async function removeNote(note: PackNote) {
    if (!await confirm({ verb: t('governance.handover-record.remove-note'), thing: note.heading, consequence: t('governance.handover-record.remove-note-consequence') })) return
    await run(`/notes/${encodeURIComponent(note.id)}`, { method: 'DELETE', body: {} }, t('governance.handover-record.note-removed'))
  }

  async function ready(post: string) {
    if (!await confirm({ verb: t('governance.handover-record.mark-ready'), thing: t('governance.handover-record.title', { post }), consequence: t('governance.handover-record.mark-ready-consequence'), tone: 'primary' })) return
    await run('/ready', { method: 'POST', body: {} }, t('governance.handover-record.ready-done'))
  }

  async function receive(post: string) {
    if (!await confirm({ verb: t('governance.handover-record.receive'), thing: t('governance.handover-record.title', { post }), consequence: t('governance.handover-record.receive-consequence'), tone: 'primary' })) return
    await run('/receive', { method: 'POST', body: {} }, t('governance.handover-record.received-done'))
  }

  return { tick, addItem, saveNote, removeNote, ready, receive, refusal, busy }
}
