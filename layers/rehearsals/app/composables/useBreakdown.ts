// A production's schedule and breakdown for its Rehearsals tab (RH-05, RH-08, RH-09): one fetch, the
// grid's people (cast first, each person once), and the writes, each refreshing the fetch.
import type { Breakdown as ServerBreakdown } from '../../server/units'

type Breakdown = ServerBreakdown & { canManage: boolean, kinds: { id: string, label: string }[] }
export interface Column { accountId: string, name: string, cast: boolean, positions: string }

export async function useBreakdown(productionId: () => string) {
  const { $api } = useNuxtApp()
  const base = () => `/api/rehearsals/productions/${encodeURIComponent(productionId())}`
  const fetched = await useAPI<Breakdown>(() => `${base()}/units`, { key: `rehearsals:breakdown:${productionId()}` })
  const castOnly = ref(true)

  const people = computed<Column[]>(() => {
    const byAccount = new Map<string, Column>()
    for (const m of fetched.data.value?.team ?? []) {
      const seen = byAccount.get(m.accountId)
      const position = m.characterName ? `${m.positionName}, ${m.characterName}` : m.positionName
      if (seen) {
        seen.cast ||= m.departmentSlug === 'cast'
        seen.positions = `${seen.positions}; ${position}`
      }
      else byAccount.set(m.accountId, { accountId: m.accountId, name: m.name, cast: m.departmentSlug === 'cast', positions: position })
    }
    return [...byAccount.values()]
  })
  const hasCast = computed(() => people.value.some(p => p.cast))
  const columns = computed(() => castOnly.value && hasCast.value ? people.value.filter(p => p.cast) : people.value)
  const members = computed(() => {
    const out = new Map<string, Map<string, string | null>>()
    for (const m of fetched.data.value?.members ?? []) {
      if (!out.has(m.unitId)) out.set(m.unitId, new Map())
      out.get(m.unitId)!.set(m.accountId, m.part)
    }
    return out
  })
  const isIn = (unitId: string, accountId: string) => members.value.get(unitId)?.has(accountId) ?? false
  const countOf = (unitId: string) => members.value.get(unitId)?.size ?? 0
  const membersOf = (unitId: string) => [...members.value.get(unitId)?.keys() ?? []]

  const saving = ref<string | null>(null)
  async function toggle(unitId: string, accountId: string) {
    const now = new Map(members.value.get(unitId) ?? [])
    if (now.has(accountId)) now.delete(accountId)
    else now.set(accountId, null)
    saving.value = `${unitId}:${accountId}`
    try {
      await $api(`${base()}/units/${unitId}/people`, { method: 'PUT', body: { people: [...now].map(([id, part]) => ({ accountId: id, part })) } })
      await fetched.refresh()
    }
    finally { saving.value = null }
  }
  async function importLines(lines: string): Promise<{ made: number, skipped: string[] }> {
    const made = await $api<{ made: number, skipped: string[] }>(`${base()}/units/import`, { method: 'POST', body: { lines } })
    await fetched.refresh()
    return made
  }

  return { ...fetched, castOnly, hasCast, people, columns, isIn, countOf, membersOf, toggle, saving, importLines }
}
