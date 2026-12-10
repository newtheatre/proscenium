// The People tab (UI-47): the team (PD-02) and core's credits (C-09) read side by side and drawn as
// one list, with each row's words, marks and menu, and the windows that change a person or a credit.
import type { DropdownMenuItem } from '@nuxt/ui'
import type { CreditedRow, TeamPage, TeamRow } from '../../shared/productions'
import { mergePeople, moveCredit, type PeopleGroup, type PersonRow } from '../../shared/people'

type Credit = NonNullable<Awaited<ReturnType<typeof useProductionCredits>>['data']['value']>['credits'][number]
type Row = PersonRow<Credit>

type Place = { group: PeopleGroup<Credit>, index: number }
interface Moves {
  t: ReturnType<typeof useT>['t']
  manage: boolean
  addMember: (m: TeamRow | null, offer?: CreditedRow | null) => void
  leave: (m: TeamRow) => void
  editCredit: (c: Credit) => void
  removeCredit: (c: Credit) => Promise<void>
  place: (group: PeopleGroup<Credit>, from: number, to: number) => Promise<void>
}

/** A row's menu: the team's moves for a lead, the credit's for anyone, destructive last. `at` is its place in a section's list. */
function personMenu({ t, manage, addMember, leave, editCredit, removeCredit, place }: Moves, row: Row, at?: Place): DropdownMenuItem[][] {
  const m = row.member
  const c = row.credit
  const current = m && !m.leftOn
  const last = at ? at.group.rows.length - 1 : 0
  return [
    [
      ...(manage && current ? [{ label: t('productions.team.change-short'), icon: 'i-lucide-pencil', onSelect: () => addMember(m) }] : []),
      ...(manage && row.offer ? [{ label: t('productions.people.add-to-team'), icon: 'i-lucide-user-plus', onSelect: () => addMember(null, row.offer) }] : []),
      ...(c ? [{ label: t('productions.people.change-credit'), icon: 'i-lucide-scroll-text', onSelect: () => editCredit(c) }] : []),
    ],
    at && at.group.rows.length > 1
      ? [
          { label: t('productions.people.move-up'), icon: 'i-lucide-arrow-up', disabled: at.index === 0, onSelect: () => { void place(at.group, at.index, at.index - 1) } },
          { label: t('productions.people.move-down'), icon: 'i-lucide-arrow-down', disabled: at.index === last, onSelect: () => { void place(at.group, at.index, at.index + 1) } },
        ]
      : [],
    [
      ...(manage && current ? [{ label: t('productions.team.leave'), icon: 'i-lucide-user-minus', color: 'error' as const, onSelect: () => leave(m) }] : []),
      // A current member's credit goes with them leaving, so only a credit no one on the team holds is removed here.
      ...(c && !current ? [{ label: t('productions.people.remove-credit'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => { void removeCredit(c) } }] : []),
    ],
  ].filter(group => group.length)
}

export async function useProductionPeople(productionId: string) {
  const { t } = useT()
  const { day } = useDates()
  const { offer } = useUndo()
  const toast = useToast()
  const teamLoad = useAPI<TeamPage>(`/api/productions/${encodeURIComponent(productionId)}/team`, { key: `productions:team:${productionId}` })
  const creditsLoad = useProductionCredits(productionId)
  const [team, credits] = await Promise.all([teamLoad, creditsLoad])

  // One boundary for both reads: without the credits, every team member would look uncredited.
  const page = computed(() => credits.data.value ? team.data.value : undefined)
  const status = computed(() => [team.status.value, credits.status.value].find(s => s === 'error' || s === 'pending') ?? team.status.value)
  const error = computed(() => team.error.value ?? credits.error.value)
  const people = computed(() => mergePeople({
    credits: credits.data.value?.credits ?? [],
    sections: credits.data.value?.sections ?? [],
    current: page.value?.current ?? [],
    left: page.value?.left ?? [],
    credited: page.value?.credited ?? [],
  }))
  const count = computed(() => people.value.groups.reduce((n, g) => n + g.rows.length, people.value.uncredited.length))
  const refresh = () => Promise.all([team.refresh(), credits.refresh()])

  // The windows: the team's own (PD-02, PD-07, PD-09) and core's credit (C-09).
  const memberDialog = ref(false)
  const member = ref<TeamRow | null>(null)
  const offered = ref<CreditedRow | null>(null)
  const leaveDialog = ref(false)
  const leaving = ref<TeamRow | null>(null)
  const creditDialog = ref(false)
  const credit = ref<Credit | null>(null)
  function addMember(m: TeamRow | null = null, o: CreditedRow | null = null) {
    member.value = m
    offered.value = o
    memberDialog.value = true
  }
  function leave(m: TeamRow) {
    leaving.value = m
    leaveDialog.value = true
  }
  function editCredit(c: Credit | null) {
    credit.value = c
    credits.refusal.value = null
    creditDialog.value = true
  }
  async function saved(message: string) {
    await refresh()
    offer(message)
  }
  async function left(message: string, noLead: boolean) {
    await refresh()
    toast.add({ title: message, description: noLead ? t('productions.team.no-lead-left') : undefined, color: noLead ? 'warning' : 'success' })
  }
  async function removeCredit(c: Credit) {
    if (await credits.remove(c)) await team.refresh()
  }

  /** A drag or a menu move within one section's list, saved as the section's whole order. */
  async function place(group: PeopleGroup<Credit>, from: number, to: number) {
    const moving = group.rows[from]?.credit
    const target = group.rows[to]?.credit
    if (!moving || !target || from === to) return
    await credits.order(group.id, moveCredit(group.order, moving.id, target.id), { credit: moving, place: to + 1, count: group.rows.length })
  }

  const { describe, marks, training } = personWords<Credit>(t, day, () => page.value)

  const actions = (row: Row, at?: Place) => personMenu({ t, manage: !!page.value?.canManage, addMember, leave, editCredit, removeCredit, place }, row, at)

  return {
    team: page, status, error, refresh, people, count,
    refusal: credits.refusal, creditsHidden: credits.creditsHidden, moved: credits.moved, sections: computed(() => credits.data.value?.sections ?? []),
    describe, marks, training, actions, place, addMember, editCredit, saved, left,
    memberDialog, member, offered, leaveDialog, leaving, creditDialog, credit,
  }
}
