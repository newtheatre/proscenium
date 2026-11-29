// Closing an action (GV-29.3, X2) from any list: done at once, dropped once confirmed; then the list
// is read again. The meeting's page and both actions lists share it.
import type { ActionRow } from '../../shared/governance'

export function useMeetingActions(done: () => unknown) {
  const { t } = useT()
  const toast = useToast()
  const { confirm } = useConfirm()
  const { act, refusal, busy } = useGovernanceAct()

  async function close(action: ActionRow, state: 'done' | 'dropped') {
    if (state === 'dropped' && !await confirm({ verb: t('governance.actions-list.drop'), thing: action.words, consequence: t('governance.actions-list.drop-consequence') })) return false
    if (!await act(`/api/governance/actions/${encodeURIComponent(action.id)}/close`, { method: 'POST', body: { state, note: null } })) return false
    toast.add({ title: t(`governance.actions-list.closed.${state}`), color: 'success' })
    await done()
    return true
  }
  return { close, refusal, busy }
}
