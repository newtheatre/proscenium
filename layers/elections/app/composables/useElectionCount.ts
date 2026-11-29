// The count tab's state (screen 14d): each ballot contest's latest count, a tie it stopped at, and
// whether every contest that needs one has a count, which is when Declare is offered (D1).
import type { ElectionConsole, ContestView, CountView, NominationView, TieNeeded } from '../../shared/views'

export function useElectionCount(detail: () => ElectionConsole, done: () => unknown) {
  const { t } = useT()
  const toast = useToast()
  const { confirm } = useConfirm()
  const { $api } = useNuxtApp()
  const { send, refusal } = useElectionsAct()
  const id = () => detail().election.id
  const contests = computed(() => detail().contests.filter(c => c.withdrawnAt === null))
  const ties = ref<Record<string, TieNeeded | null>>({})

  const { data, status, error, refresh } = useAsyncData(`elections:counts:${id()}`, async () => {
    const ballot = contests.value.filter(c => c.voting === 'ballot')
    const [nominations, ...counts] = await Promise.all([
      $api<{ nominations: NominationView[] }>(`/api/elections/${encodeURIComponent(id())}/nominations`),
      ...ballot.map(c => $api<{ count: CountView | null }>(`/api/elections/contests/${encodeURIComponent(c.id)}/count`)),
    ])
    return { valid: nominations.nominations.filter(n => n.state === 'valid'), counts: Object.fromEntries(ballot.map((c, i) => [c.id, counts[i]!.count])) as Record<string, CountView | null> }
  })

  /** E6: a seat contest without RON and no more valid candidates than seats is returned with no count. */
  const unopposed = (c: ContestView) => c.kind === 'seats' && !c.includeRon && (data.value?.valid ?? []).filter(n => n.contestId === c.id).length <= c.seats
  const needsCount = (c: ContestView) => c.voting === 'ballot' && !unopposed(c)
  const countOf = (c: ContestView) => data.value?.counts[c.id] ?? null
  const namesOf = (c: ContestView) => Object.fromEntries((data.value?.valid ?? []).filter(n => n.contestId === c.id).map(n => [n.id, n.ballotName]))
  const ready = computed(() => !!data.value && contests.value.filter(needsCount).every(c => !!countOf(c)))

  async function run(c: ContestView) {
    const answer = await send<{ countId: string } | { tieNeeded: TieNeeded }>(`/api/elections/contests/${encodeURIComponent(c.id)}/count`)
    if (!answer) return
    ties.value = { ...ties.value, [c.id]: 'tieNeeded' in answer ? answer.tieNeeded : null }
    if ('countId' in answer) toast.add({ title: t('elections.count.counted', { title: c.title }), color: 'success' })
    await refresh()
  }
  async function resolve(c: ContestView, how: 'app' | 'room', chosen?: string) {
    if (!await send(`/api/elections/contests/${encodeURIComponent(c.id)}/tie`, { how, chosen: chosen ?? null })) return
    await run(c)
  }
  async function declare() {
    const e = detail().election
    if (!await confirm({ verb: t('elections.count.declare'), thing: e.title, consequence: t('elections.count.declare-consequence'), tone: 'primary' })) return
    if (!await send(`/api/elections/${encodeURIComponent(e.id)}/declare`)) return
    toast.add({ title: t('elections.count.declared'), color: 'success' })
    await done()
  }

  return { data, status, error, refresh, contests, ties, unopposed, needsCount, countOf, namesOf, ready, run, resolve, declare, refusal }
}
