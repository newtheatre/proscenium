// The responses table's view (FB-401): the page, the days, the stage, an answer to pick out, and the
// response open beside it. On the responses page it lives in the address, so a view can be sent to
// somebody else; over another page (`local`) it is kept here and that page's address is left alone.
import { parseDate, toZoned } from '@internationalized/date'

type Change = Record<string, string | number | undefined>
type Query = Record<string, unknown>
const text = (v: unknown) => typeof v === 'string' && v ? v : undefined

/** Where the view is kept: the address, or this screen alone. */
function useKept(local: boolean) {
  if (local) {
    const kept = ref<Query>({})
    return { query: () => kept.value, replace: (next: Query) => { kept.value = next }, resolve: () => undefined }
  }
  const route = useRoute()
  const router = useRouter()
  return {
    query: (): Query => route.query,
    replace: (next: Query) => { router.replace({ query: next as Record<string, string | undefined> }) },
    resolve: (next: Query): string | undefined => router.resolve({ query: next as Record<string, string> }).fullPath,
  }
}

export function useFormsResponsesView(options: { local?: boolean } = {}) {
  const kept = useKept(!!options.local)
  const { zone } = useDates()
  const view = computed(() => {
    const q = kept.query()
    return { page: Number(text(q.page)) || 1, from: text(q.from), to: text(q.to), question: text(q.question), value: text(q.value), stage: text(q.stage) }
  })
  // The address holds days; the server takes instants, so a day becomes its start in the theatre's time zone.
  function instant(day: string | undefined, add = 0) {
    try { return day ? toZoned(parseDate(day).add({ days: add }), zone.value).toDate().getTime() : undefined }
    catch { return undefined }
  }
  const asked = computed(() => ({ ...view.value, from: instant(view.value.from), to: instant(view.value.to, 1) }))
  /** What the server is asked for: the view with the days as instants, and nothing left at its default. */
  const query = computed(() => Object.fromEntries(Object.entries(asked.value).filter(([k, v]) => v !== undefined && !(k === 'page' && v === 1))))
  /** Changes the view, back to its first page and with no response open. */
  function show(change: Change) {
    const next: Record<string, string> = {}
    for (const [k, v] of Object.entries({ ...view.value, page: 1, ...change, open: undefined })) if (v !== undefined && v !== '' && !(k === 'page' && v === 1)) next[k] = String(v)
    kept.replace(next)
  }
  const clear = () => kept.replace({})
  const page = computed({ get: () => view.value.page, set: (p: number) => show({ page: p }) })
  const from = computed({ get: () => view.value.from ?? '', set: (day: string | null) => show({ from: day || undefined }) })
  const to = computed({ get: () => view.value.to ?? '', set: (day: string | null) => show({ to: day || undefined }) })
  const stage = computed({ get: () => view.value.stage, set: (key: string | undefined) => show({ stage: key }) })
  const question = computed({ get: () => view.value.question, set: (id: string | undefined) => show({ question: id, value: undefined }) })
  const filterCount = computed(() => [view.value.from, view.value.to, view.value.question, view.value.stage].filter(Boolean).length)
  const filtered = computed(() => filterCount.value > 0)

  const openId = computed(() => text(kept.query().open))
  const open = (id: string) => kept.replace({ ...kept.query(), open: id })
  /** The address of the view with this response open; none over another page, where a row opens with a button. */
  const openTo = (id: string): string | undefined => kept.resolve({ ...kept.query(), open: id })
  const close = () => kept.replace({ ...kept.query(), open: undefined })

  return { view, query, show, clear, page, from, to, stage, question, filtered, filterCount, openId, open, openTo, close }
}
