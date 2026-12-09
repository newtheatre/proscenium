// The Complimentary tickets screen's data and its decisions: approve, decline and withdraw, each
// confirmed where it cannot be undone and told back in a toast that names who was sent what.
export type CompState = 'requested' | 'approved' | 'declined' | 'issued' | 'withdrawn'
export interface CompEntry {
  id: string
  state: CompState
  quantity: number
  createdAt: number
  decidedAt: number | null
  orderId: string | null
  reference: string | null
  performanceId: string
  show: string
  startsAt: number
  band: string
  forName: string
  reason: string
  requestedBy: string
  decidedBy: string | null
  route: 'asked' | 'booking'
  reservation: string | null
  givenSoFar?: number
  company: string | null
  companyAllowance: number | null
  companyUsed?: number
  openable?: boolean
}
export interface CompOffer { id: string, title: string, label: string | null, startsAt: number, bands: { id: string, name: string }[] }
export interface CompsScreen { mine: CompEntry[], waiting: CompEntry[], decided: CompEntry[], given: CompEntry[], performances: CompOffer[], needsApproval: boolean, cap: number | null, now: number }

export const COMP_TONES = { requested: 'info', approved: 'info', issued: 'success', declined: 'danger', withdrawn: 'neutral' } as const

/** The words a comp is told in, shared by the screen's sections. */
export function useCompWords() {
  const { t } = useT()
  const { dateTime } = useDates()
  const ticketsFor = (r: CompEntry) => r.company
    ? t('box-office.comps.tickets-for-company', { count: r.quantity, name: r.forName, company: r.company })
    : t('box-office.comps.tickets-for', { count: r.quantity, name: r.forName })
  /** CO-50: what the company already holds or waits for on the production, against its allowance. */
  const allowanceLine = (r: CompEntry) => r.company && r.companyAllowance !== null && r.companyUsed !== undefined
    ? t('box-office.comps.allowance-line', { company: r.company, used: r.companyUsed, allowance: r.companyAllowance })
    : null
  const when = (r: CompEntry) => `${r.show}, ${dateTime(r.startsAt)}`
  const seats = (r: CompEntry) => r.reservation ? t('box-office.comps.reservation', { reference: r.reservation }) : r.band
  /** How the tickets came to be given: asked for and decided, or made free on a booking. */
  function how(r: CompEntry): string {
    const words = { name: r.requestedBy, approver: r.decidedBy ?? '', reference: r.reference ?? '' }
    if (r.route === 'booking') return t(r.decidedBy ? 'box-office.comps.how.booking-approved' : 'box-office.comps.how.booking', words)
    if (r.state === 'issued') return t(r.decidedBy ? 'box-office.comps.how.approved' : 'box-office.comps.how.direct', words)
    if (r.state === 'declined' && r.decidedBy) return t('box-office.comps.how.declined', words)
    return t('box-office.comps.asked-by', words)
  }
  return { ticketsFor, allowanceLine, when, seats, how }
}

export async function useComps() {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { confirm } = useConfirm()
  const toast = useToast()
  const { toRefusal } = useRefusal()
  const { ticketsFor } = useCompWords()

  // PROTOTYPE: ?fixture=1 shows a fixed busy week and stubs every decision.
  const fixture = useRoute().query.fixture === '1'
  const { data, status, error, refresh } = await useAPI<CompsScreen>('/api/box-office/comps', { key: 'box-office:comps' })
  if (fixture) data.value = compsPrototypeFixture()

  // Your own still waiting; withdrawn and declined fold away, yours and those you declined, once each.
  const yours = computed(() => (data.value?.mine ?? []).filter(r => r.state === 'requested' || r.state === 'approved'))
  const closed = computed(() => {
    const seen = new Map<string, CompEntry>()
    for (const r of [...(data.value?.mine ?? []), ...(data.value?.decided ?? [])]) if (r.state === 'withdrawn' || r.state === 'declined') seen.set(r.id, r)
    return [...seen.values()].sort((a, b) => b.createdAt - a.createdAt)
  })

  const busy = ref<string | null>(null)
  async function act(r: CompEntry, verb: 'approve' | 'decline' | 'withdraw') {
    if (verb !== 'approve' && !await confirm({ verb: t(`box-office.comps.${verb}.verb`), thing: ticketsFor(r), consequence: t(`box-office.comps.${verb}.consequence`), button: t(`box-office.comps.${verb}.button`) })) return
    if (fixture) return void toast.add({ title: `Prototype: would ${verb} ${ticketsFor(r)}`, color: 'info' })
    busy.value = r.id
    try {
      await $api(`/api/box-office/comps/${encodeURIComponent(r.id)}/${verb}`, { method: 'POST', body: {} })
      toast.add({ title: t(`box-office.comps.${verb}.done`, { count: r.quantity, name: r.forName }), color: 'success' })
      await refresh()
    }
    catch (e) {
      const refused = toRefusal(e)
      toast.add({ title: refused.reason, description: refused.remedy, color: 'error' })
    }
    finally {
      busy.value = null
    }
  }

  return { data, status, error, refresh, yours, closed, busy, act }
}
