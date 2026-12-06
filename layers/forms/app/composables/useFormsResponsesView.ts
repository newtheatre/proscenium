// The responses table's view, kept in the address (FB-401): the page, the days, the stage, an answer
// to pick out, and the response open beside it, so a view can be sent to somebody else.
import { parseDate, toZoned } from '@internationalized/date'

type Change = Record<string, string | number | undefined>
const text = (v: unknown) => typeof v === 'string' && v ? v : undefined

export function useFormsResponsesView() {
  const route = useRoute()
  const router = useRouter()
  const { zone } = useDates()
  const view = computed(() => ({ page: Number(text(route.query.page)) || 1, from: text(route.query.from), to: text(route.query.to), question: text(route.query.question), value: text(route.query.value), stage: text(route.query.stage) }))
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
    router.replace({ query: next })
  }
  const clear = () => router.replace({ query: {} })
  const page = computed({ get: () => view.value.page, set: (p: number) => show({ page: p }) })
  const from = computed({ get: () => view.value.from ?? '', set: (day: string | null) => show({ from: day || undefined }) })
  const to = computed({ get: () => view.value.to ?? '', set: (day: string | null) => show({ to: day || undefined }) })
  const stage = computed({ get: () => view.value.stage, set: (key: string | undefined) => show({ stage: key }) })
  const question = computed({ get: () => view.value.question, set: (id: string | undefined) => show({ question: id, value: undefined }) })
  const filterCount = computed(() => [view.value.from, view.value.to, view.value.question, view.value.stage].filter(Boolean).length)
  const filtered = computed(() => filterCount.value > 0)

  const openId = computed(() => text(route.query.open))
  const open = (id: string) => router.replace({ query: { ...route.query, open: id } })
  const openTo = (id: string) => router.resolve({ query: { ...route.query, open: id } }).fullPath
  const close = () => router.replace({ query: { ...route.query, open: undefined } })

  return { view, query, show, clear, page, from, to, stage, question, filtered, filterCount, openId, open, openTo, close }
}
