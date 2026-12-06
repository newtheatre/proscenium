// The loans list's tabs (S4): requests, approved, out, overdue and pull lists still being gathered,
// with finished loans apart.
import type { LoanRow } from '../../shared/loans'

export const LOAN_TABS = ['requested', 'approved', 'out', 'overdue', 'draft'] as const
export type LoanTab = typeof LOAN_TABS[number]
const FINISHED = new Set(['returned', 'declined', 'cancelled'])

export function useLoanList(loans: Ref<LoanRow[] | undefined>) {
  // Overdue as of when the list was loaded; the list reloads with the page.
  const now = Date.now()
  // A home card links straight to a tab, such as ?tab=overdue; otherwise the first tab with anything in it opens.
  const asked = LOAN_TABS.find(k => k === useRoute().query.tab)
  const tab = ref<LoanTab>(asked ?? 'requested')
  const q = ref('')
  const words = computed(() => q.value.trim().toLowerCase())
  const found = computed(() => (loans.value ?? []).filter(l => !words.value || `${l.borrower} ${l.department}`.toLowerCase().includes(words.value)))
  const overdue = (l: LoanRow) => l.state === 'out' && l.dueBackAt < now
  const tabOf = (l: LoanRow): LoanTab | null => FINISHED.has(l.state) ? null : overdue(l) ? 'overdue' : l.state as LoanTab
  const counts = computed(() => Object.fromEntries(LOAN_TABS.map(k => [k, found.value.filter(l => tabOf(l) === k).length])) as Record<LoanTab, number>)
  if (!asked) watch(counts, (c) => { if (!c[tab.value]) tab.value = LOAN_TABS.find(k => c[k]) ?? tab.value }, { immediate: true })
  const shown = computed(() => found.value.filter(l => tabOf(l) === tab.value))
  const finished = computed(() => found.value.filter(l => FINISHED.has(l.state)))
  return { tab, q, counts, shown, finished, overdue }
}
