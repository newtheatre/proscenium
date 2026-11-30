// The nominee's own answers on Your elections (EL-12, EL-14): accept or decline a nomination someone
// else made, and withdraw, each confirmed where it cannot be undone.
import type { MyNomination } from '../../shared/views'

const LIVE = ['draft', 'awaiting-support', 'submitted', 'valid']

export function useMyNominations(refresh: () => Promise<unknown>) {
  const { t } = useT()
  const toast = useToast()
  const { confirm } = useConfirm()
  const { send, refusal } = useElectionsAct()
  const path = (n: MyNomination, act: string) => `/api/elections/nominations/${encodeURIComponent(n.id)}/${act}`
  const thing = (n: MyNomination) => t('elections.mine.nomination-thing', { contest: n.contest, election: n.election })

  async function act(n: MyNomination, act: 'answer' | 'withdraw', body: object, done: string) {
    if (!await send(path(n, act), body)) return
    toast.add({ title: t(done), color: 'success' })
    await refresh()
  }
  async function accept(n: MyNomination) {
    await act(n, 'answer', { answer: 'accept' }, 'elections.mine.accepted')
  }
  async function decline(n: MyNomination) {
    if (!await confirm({ verb: t('elections.mine.decline'), thing: thing(n), consequence: t('elections.mine.decline-help'), button: t('elections.mine.decline') })) return
    await act(n, 'answer', { answer: 'decline' }, 'elections.mine.declined')
  }
  async function withdraw(n: MyNomination) {
    if (!await confirm({ verb: t('elections.mine.withdraw'), thing: thing(n), consequence: t('elections.mine.withdraw-help'), button: t('elections.mine.withdraw') })) return
    await act(n, 'withdraw', {}, 'elections.mine.withdrawn')
  }
  const mayWithdraw = (n: MyNomination) => LIVE.includes(n.state)
  return { accept, decline, withdraw, mayWithdraw, refusal }
}
