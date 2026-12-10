// Everything the responses screen's parts share (FB-401 to FB-403), whether it is drawn as a page
// (pages/console/forms/[id]/responses) or as a layer over the page where the form is used
// (FormsResponsesLayer, part 17): the table's data, its view, its columns and the rows ticked.
// The host calls it once, then waits for `ready`; its parts read it through `useFormsResponsesOf()`.
import type { CalculationType } from '../../shared/engine'
import type { Figure } from '../../shared/figures'
import type { FormsMove, FormsStage } from './useFormsResponse'

interface Column { questionId: string, key: string, label: string, type: string, dataClass: string, retired: boolean }
interface FigureColumn { id: string, key: string, label: string, type: CalculationType, restricted: boolean }
interface Row { figures: Record<string, Figure>, id: string, reference: string, version: number, who: string | null, submittedAt: number, stage: { key: string | null, name: string, kind: string } | null, cells: Record<string, { text: string, restricted: boolean }> }
/** The place being read, with how many responses came from anywhere else. */
export interface FormsResponsesPlace { id: string, slot: string, label: string, subject: string, name: string | null, elsewhere: number }
export interface FormsResponsesTable {
  form: { id: string, title: string, slug: string, anonymous: boolean, status: string, published?: boolean, canEdit?: boolean }
  place: FormsResponsesPlace | null
  columns: Column[]
  calculations?: FigureColumn[]
  rows: Row[]
  stages: (FormsStage & { moves: FormsMove[] })[]
  total: number
  page: number
  pageSize: number
  canExport: boolean
}

interface ScreenOptions {
  /** Drawn over another page: the view is kept here, not in the address. */
  local?: boolean
  /** A place the form is used: its responses are shown first, with a way to see every one. */
  place?: string
}

const RESPONSES_SCREEN = Symbol('forms.responses')

export function useFormsResponsesScreen(formId: () => string, options: ScreenOptions = {}) {
  const { t } = useT()
  const { dateTime } = useDates()
  const { figure } = useFormsFigures()
  const view = useFormsResponsesView({ local: options.local })
  // Over a place, its responses come first; "everywhere" is every response the form has had.
  const where = ref<'here' | 'everywhere'>('here')
  const scope = computed({
    get: () => where.value,
    set: (to: 'here' | 'everywhere') => {
      where.value = to
      view.show({})
    },
  })
  const asked = computed(() => ({ ...view.query.value, ...(options.place && where.value === 'here' ? { place: options.place } : {}) }))
  const fetched = useAPI<FormsResponsesTable>(() => `/api/forms/forms/${formId()}/responses`, { query: asked, key: () => `forms:responses:${formId()}:${JSON.stringify(asked.value)}` })
  const { data, status, error, refresh } = fetched
  // The place as first read, so it stays named while every response is shown.
  const place = ref<FormsResponsesPlace | null>(null)
  watchEffect(() => { if (data.value?.place) place.value = data.value.place })

  const filtering = ref(false)
  const phone = useScreenQuery('(max-width: 639px)')
  // The bar stays once there has been something to filter, so it does not come and go as a view loads.
  const hasAny = ref(false)
  watchEffect(() => { if (data.value?.total || view.filtered.value) hasAny.value = true })
  const stageItems = computed(() => (data.value?.stages ?? []).map(s => ({ value: s.key, label: s.name })))
  // Questions a response can be picked out by: an answer that is one value, and never a sealed one.
  const pickable = computed(() => (data.value?.columns ?? []).filter(c => c.dataClass !== 'special' && !['text.long', 'address', 'file'].includes(c.type)))
  const questionItems = computed(() => pickable.value.map(c => ({ value: c.questionId, label: c.label || c.key })))
  const typed = ref(view.view.value.value ?? '')
  watch(() => view.view.value.value, (v) => { typed.value = v ?? '' })

  const { hidden, columnItems } = useFormsResponsesColumns(formId, () => data.value?.columns)
  const choice = useFormsResponsesChoice(() => data.value?.rows, () => data.value?.stages)
  const columns = computed(() => [
    ...(choice.canMoveMany.value ? [{ id: 'select' }] : []),
    { accessorKey: 'reference', header: t('forms.screens.responses.reference') },
    { accessorKey: 'sent', header: t('forms.screens.responses.sent') },
    ...(data.value?.stages.length ? [{ accessorKey: 'stage', header: t('forms.screens.responses.stage') }] : []),
    ...(data.value?.form.anonymous ? [] : [{ accessorKey: 'who', header: t('forms.screens.responses.from') }]),
    ...(data.value?.columns ?? []).filter(c => !hidden.value.includes(c.questionId)).map(c => ({ accessorKey: `q:${c.questionId}`, header: c.retired ? t('forms.screens.responses.removed', { name: c.label || c.key }) : c.label || c.key })),
    ...(data.value?.calculations ?? []).map(c => ({ accessorKey: `c:${c.id}`, header: c.label })),
  ].map(c => ({ ...c, meta: { class: { td: 'max-w-64 truncate', th: 'max-w-64 truncate' } } })))
  const rows = computed(() => (data.value?.rows ?? []).map(r => ({
    id: r.id,
    reference: r.reference,
    sent: dateTime(r.submittedAt),
    who: r.who ?? '',
    stage: r.stage,
    ...Object.fromEntries((data.value?.columns ?? []).map(c => [`q:${c.questionId}`, r.cells[c.questionId]?.restricted ? t('forms.screens.answers.restricted') : r.cells[c.questionId]?.text ?? ''])),
    ...Object.fromEntries((data.value?.calculations ?? []).map(c => [`c:${c.id}`, c.restricted ? t('forms.screens.answers.restricted') : figure(c, r.figures?.[c.id])])),
  })))
  const exportUrl = computed(() => {
    const params = new URLSearchParams(Object.entries(asked.value).filter(([k]) => k !== 'page').map(([k, v]) => [k, String(v)]))
    return `/api/forms/forms/${formId()}/responses/export${params.size ? `?${params}` : ''}`
  })

  // ---- one move on several responses ----
  const movingMany = ref<FormsMove | null>(null)
  const target = computed(() => ({ many: choice.chosenRows.value.map(r => r.id) }))
  async function movedMany(done: { cleared: boolean }) {
    if (done.cleared) choice.chooseNone()
    await refresh()
  }

  const screen = { formId, local: !!options.local, data, status, error, refresh, ...view, scope, place, filtering, phone, hasAny, stageItems, questionItems, typed, columnItems, hidden, ...choice, columns, rows, exportUrl, movingMany, target, movedMany }
  provide(RESPONSES_SCREEN, screen)
  return { ...screen, ready: fetched }
}

export type FormsResponsesScreen = Omit<ReturnType<typeof useFormsResponsesScreen>, 'ready'>
/** The responses screen this part is drawn in. */
export const useFormsResponsesOf = (): FormsResponsesScreen => inject<FormsResponsesScreen>(RESPONSES_SCREEN)!
