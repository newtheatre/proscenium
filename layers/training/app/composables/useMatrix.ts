// K7's state: the filters kept in the address, the page of people they choose, and the export link.
import type { Cell } from '../../server/console-people'

export interface MatrixPage {
  columns: { id: string, title: string }[]
  rows: { id: string, name: string | null, cells: Record<string, Cell> }[]
  total: number
  page: number
  size: number
}

export function useMatrix() {
  const route = useRoute()
  const router = useRouter()
  const one = (key: string) => (typeof route.query[key] === 'string' ? route.query[key] as string : undefined)
  const filter = (key: string) => computed({
    get: () => one(key),
    set: (value?: string) => { void router.replace({ query: { ...route.query, [key]: value || undefined, page: undefined } }) },
  })
  const q = filter('q')
  const competency = filter('competency')
  const within = filter('within')
  const page = computed({
    get: () => Number(one('page') ?? 1),
    set: (value: number) => { void router.replace({ query: { ...route.query, page: value > 1 ? String(value) : undefined } }) },
  })
  const query = computed(() => ({ q: q.value, competency: competency.value, within: within.value, page: page.value }))
  const exportHref = computed(() => {
    const params = new URLSearchParams()
    for (const [k, v] of Object.entries(query.value)) if (v !== undefined && k !== 'page') params.set(k, String(v))
    return `/api/training/console/matrix/export?${params}`
  })
  return { q, competency, within, page, query, exportHref }
}

/** A cell's word, icon and tone: the shape repeats the word, so colour is never the only signal. */
export function useCellWords() {
  const { t } = useT()
  const LOOK = {
    'held': { icon: 'i-lucide-circle-check', tone: 'text-success' },
    'expiring': { icon: 'i-lucide-triangle-alert', tone: 'text-warning' },
    'lapsed': { icon: 'i-lucide-circle-x', tone: 'text-error' },
    'not-held': { icon: 'i-lucide-circle', tone: 'text-muted' },
  } as const
  return (cell: Cell) => ({ ...LOOK[cell], label: t(`training.matrix.cell.${cell}`) })
}
