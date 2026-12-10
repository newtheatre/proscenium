// What a row of the People tab says (UI-47): its line of description, its marks and the training it
// lacks, from the team's page as last read.
import type { TeamPage, TeamRow } from '../../shared/productions'
import type { CreditLine, PersonRow } from '../../shared/people'

type Visibility = 'public' | 'members' | 'hidden'
type Shown = CreditLine & { accountLabel: string | null, visibility: Visibility }
export interface PersonMark { label: string, color: 'neutral' | 'warning', variant: 'subtle' | 'outline', icon?: string }

const SHOWN: Record<Visibility, string> = { public: 'i-lucide-globe', members: 'i-lucide-users', hidden: 'i-lucide-eye-off' }

export function personWords<C extends Shown>(t: ReturnType<typeof useT>['t'], day: ReturnType<typeof useDates>['day'], page: () => TeamPage | undefined) {
  const position = (m: TeamRow) => m.characterName ? t('productions.team.as-character', { position: m.positionName, character: m.characterName }) : m.positionName
  const creditedAs = (row: PersonRow<C>) => !row.credit
    ? undefined
    : row.member && row.credit.creditedName !== row.member.name
      ? t('productions.people.credited-as-named', { role: row.credit.role, name: row.credit.creditedName })
      : t('productions.people.credited-as', { role: row.credit.role })
  const linked = (c: C) => c.accountId ? t('productions.people.linked', { name: c.accountLabel ?? c.creditedName }) : t('productions.people.not-linked')

  function describe(row: PersonRow<C>): string {
    const m = row.member
    if (!m) return [creditedAs(row), linked(row.credit!)].join(' · ')
    const dates = m.leftOn ? t('productions.team.joined-left', { joined: day(m.joinedOn), left: day(m.leftOn) }) : t('productions.team.joined-on', { date: day(m.joinedOn) })
    // A credit that only repeats the position and the person's name says nothing more.
    const same = row.credit?.role === m.positionName && row.credit.creditedName === m.name
    return [position(m), ...(same ? [] : [creditedAs(row) ?? t('productions.team.credit-none')]), dates].join(' · ')
  }
  function marks(row: PersonRow<C>): PersonMark[] {
    const m = row.member
    const current = m && !m.leftOn ? m : null
    const d = page()
    const out: PersonMark[] = []
    if (!m) out.push({ label: t('productions.people.credit-only'), color: 'neutral', variant: 'outline' })
    if (current?.lead) out.push({ label: t('productions.team.lead'), color: 'neutral', variant: 'subtle' })
    if (current && d?.underEighteen.includes(current.accountId)) out.push({ label: t('productions.team.under-18'), color: 'warning', variant: 'subtle' })
    if (m && d?.training[m.teamMemberId]) out.push({ label: t('productions.team.training-needed'), color: 'warning', variant: 'subtle', icon: 'i-lucide-graduation-cap' })
    if (row.credit) out.push({ label: t(`productions.people.shown.${row.credit.visibility}`), color: 'neutral', variant: 'outline', icon: SHOWN[row.credit.visibility] })
    return out
  }
  const training = (row: PersonRow<C>) => row.member ? page()?.training[row.member.teamMemberId]?.map(g => g.reason ?? g.label).join(' ') : undefined
  return { describe, marks, training }
}
