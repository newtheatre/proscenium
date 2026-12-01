<!-- The responses to one form (FB-401, FB-402): a row per response and a column per question the
     form has ever had. The filters and the page live in the address, so a view can be sent to
     somebody else. A response opens beside the table; a restricted answer stays shut until somebody
     who may open it asks to, and each time is recorded. -->
<script setup lang="ts">
import { parseDate, toZoned } from '@internationalized/date'
import { UDrawer, UPopover } from '#components'
import type { ReviewResult } from '../../../../components/FormsReviewResult.vue'
import type { CalculationType, Definition } from '../../../../../shared/engine'
import type { Figure } from '../../../../../shared/figures'
import type { ShownAnswer } from '../../../../components/FormsAnswers.vue'

interface Column { questionId: string, key: string, label: string, type: string, dataClass: string, retired: boolean }
interface Stage { key: string, name: string, kind: string }
interface Move { key: string, label: string, to: string, toKind: string, decision: boolean, needsReason: boolean }
interface FigureColumn { id: string, key: string, label: string, type: CalculationType, restricted: boolean }
interface Row { figures: Record<string, Figure>, id: string, reference: string, version: number, who: string | null, submittedAt: number, stage: { key: string | null, name: string, kind: string } | null, cells: Record<string, { text: string, restricted: boolean }> }
interface Table {
  form: { id: string, title: string, slug: string, anonymous: boolean, status: string, published?: boolean, canEdit?: boolean }
  columns: Column[]
  calculations?: FigureColumn[]
  rows: Row[]
  stages: (Stage & { moves: Move[] })[]
  total: number
  page: number
  pageSize: number
  canExport: boolean
  canReadSpecial: boolean
}
interface One {
  response: { id: string, reference: string, version: number, submittedAt: number, respondentEmail: string | null }
  definition: Definition
  answers: ShownAnswer[]
  restricted: boolean
  calculated?: Record<string, Figure> | null
  marking: { score: number, outOf: number, passed: boolean | null, perQuestion: { questionId: string, correct: boolean, points: number, outOf: number }[] } | null
  revision: number
  revisions: number
  changed: string[]
  stage: (Stage & { note: string | null }) | null
  moves: Move[]
  history: { at: number, from: string | null, to: string, toKind: string, move: string, withdrawn: boolean, revision: number, by: string | null, note: string | null }[]
  review: (ReviewResult & { stage: string, mode: 'scores' | 'vote', open: boolean, released: boolean, conflicted: number, quorum: number | null, quorate: boolean, canRelease: boolean }) | null
  decision: { at: number, reason: string | null } | null
  about: { slot: string, label: string, name: string | null } | null
  actions: { id: string, action: string, label: string | null, state: 'waiting' | 'done' | 'skipped' | 'failed', detail: string | null, at: number, canRunAgain: boolean, record: { type: string, id: string, title: string, to?: string } | null }[]
}

definePageMeta({ layout: 'console' })
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { dateTime, zone } = useDates()
const { figure } = useFormsFigures()
const { confirm } = useConfirm()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const formId = computed(() => String(route.params.id))

// ---- the view, from the address ----
const text = (v: unknown) => typeof v === 'string' && v ? v : undefined
const view = computed(() => ({ page: Number(text(route.query.page)) || 1, from: text(route.query.from), to: text(route.query.to), question: text(route.query.question), value: text(route.query.value), stage: text(route.query.stage) }))
// The address holds days; the server takes instants, so a day becomes its start in the theatre's time zone.
function instant(day: string | undefined, add = 0) {
  try { return day ? toZoned(parseDate(day).add({ days: add }), zone.value).toDate().getTime() : undefined }
  catch { return undefined }
}
const asked = computed(() => ({ ...view.value, from: instant(view.value.from), to: instant(view.value.to, 1) }))
const query = computed(() => Object.fromEntries(Object.entries(asked.value).filter(([k, v]) => v !== undefined && !(k === 'page' && v === 1))))
const { data, status, error, refresh } = await useAPI<Table>(() => `/api/forms/forms/${formId.value}/responses`, { query, key: () => `forms:responses:${formId.value}:${JSON.stringify(query.value)}` })
function show(change: Record<string, string | number | undefined>) {
  const next: Record<string, string> = {}
  for (const [k, v] of Object.entries({ ...view.value, page: 1, ...change, open: undefined })) if (v !== undefined && v !== '' && !(k === 'page' && v === 1)) next[k] = String(v)
  router.replace({ query: next })
}
const page = computed({ get: () => view.value.page, set: (p: number) => show({ page: p }) })
const from = computed({ get: () => view.value.from ?? '', set: (day: string | null) => show({ from: day || undefined }) })
const to = computed({ get: () => view.value.to ?? '', set: (day: string | null) => show({ to: day || undefined }) })
const filtered = computed(() => !!(view.value.from || view.value.to || view.value.question || view.value.stage))
const filterCount = computed(() => [view.value.from, view.value.to, view.value.question, view.value.stage].filter(Boolean).length)
// The filters open from one button: a popover on a laptop, a drawer from the bottom on a phone.
const filtering = ref(false)
const phone = useScreenQuery('(max-width: 639px)')
// The bar stays once there has been something to filter, so it does not come and go as a view loads.
const hasAny = ref(false)
watchEffect(() => { if (data.value?.total || filtered.value) hasAny.value = true })
const stage = computed({ get: () => view.value.stage, set: (key: string | undefined) => show({ stage: key }) })
const stageItems = computed(() => (data.value?.stages ?? []).map(s => ({ value: s.key, label: s.name })))

// Questions a response can be picked out by: an answer that is one value, and never a sealed one.
const pickable = computed(() => (data.value?.columns ?? []).filter(c => c.dataClass !== 'special' && !['text.long', 'address', 'file'].includes(c.type)))
const questionItems = computed(() => pickable.value.map(c => ({ value: c.questionId, label: c.label || c.key })))
const question = computed({ get: () => view.value.question, set: (id: string | undefined) => show({ question: id, value: undefined }) })
const typed = ref(view.value.value ?? '')
watch(() => view.value.value, (v) => { typed.value = v ?? '' })

// ---- which question columns are shown: kept on this device for this form ----
const hidden = ref<string[]>([])
const hiddenKey = computed(() => `forms:columns:${formId.value}`)
onMounted(() => {
  try { hidden.value = JSON.parse(localStorage.getItem(hiddenKey.value) ?? '[]') as string[] }
  catch { /* nothing kept */ }
})
function showColumn(id: string, on: boolean) {
  hidden.value = on ? hidden.value.filter(h => h !== id) : [...hidden.value, id]
  try { localStorage.setItem(hiddenKey.value, JSON.stringify(hidden.value)) }
  catch { /* storage is off: the choice lasts for this visit */ }
}
const columnItems = computed(() => (data.value?.columns ?? []).map(c => ({
  type: 'checkbox' as const,
  label: c.label || c.key,
  checked: !hidden.value.includes(c.questionId),
  onUpdateChecked: (on: boolean) => showColumn(c.questionId, on),
  onSelect: (e: Event) => e.preventDefault(),
})))
const columns = computed(() => [
  ...(canMoveMany.value ? [{ id: 'select' }] : []),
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
  const params = new URLSearchParams(Object.entries(query.value).filter(([k]) => k !== 'page').map(([k, v]) => [k, String(v)]))
  return `/api/forms/forms/${formId.value}/responses/export${params.size ? `?${params}` : ''}`
})

// ---- one response, beside the table ----
const openId = computed(() => text(route.query.open))
const one = ref<One | null>(null)
const opening = ref(false)
const revealed = ref(false)
async function load(reveal = revealed.value, revision?: number) {
  if (!openId.value) return
  opening.value = true
  try {
    const ask = new URLSearchParams({ ...(reveal ? { reveal: '1' } : {}), ...(revision ? { revision: String(revision) } : {}) })
    one.value = await $api<One>(`/api/forms/forms/${formId.value}/responses/${openId.value}${ask.size ? `?${ask}` : ''}` as string)
    revealed.value = reveal
  }
  catch (e) {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
    if (!reveal) close()
  }
  opening.value = false
}
watch(openId, (id) => {
  one.value = null
  revealed.value = false
  if (id) load(false)
}, { immediate: true })
const revisionItems = computed(() => Array.from({ length: one.value?.revisions ?? 0 }, (_, i) => ({ value: i + 1, label: t(i + 1 === one.value!.revisions ? 'forms.screens.responses.revision-latest' : 'forms.screens.responses.revision-n', { n: i + 1 }) })).reverse())
const revision = computed({ get: () => one.value?.revision, set: (n: number | undefined) => { load(revealed.value, n) } })

// ---- what other modules were asked to do ----
async function runAgain(runId: string) {
  if (!one.value) return
  try {
    await $api(`/api/forms/forms/${formId.value}/responses/${one.value.response.id}/actions/${runId}/run` as string, { method: 'POST', body: {} })
    toast.add({ title: t('forms.screens.actions.queued'), color: 'success' })
  }
  catch (e) {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
  }
  await load()
}
const runTone = { waiting: 'info', done: 'success', skipped: 'neutral', failed: 'danger' } as const

// ---- releasing its reviews to the panel ----
async function release() {
  if (!one.value?.review) return
  // Releasing ends the reviewing: nobody can hand in or change a review afterwards.
  const { submitted, assigned } = one.value.review
  if (submitted < assigned && !(await confirm({ verb: t('forms.screens.review.release-verb'), thing: t('forms.screens.review.release-thing'), consequence: t('forms.screens.review.release-early', { done: submitted, of: assigned }) }))) return
  try {
    await $api(`/api/forms/forms/${formId.value}/responses/${one.value.response.id}/release` as string, { method: 'POST' })
    toast.add({ title: t('forms.screens.review.released'), color: 'success' })
  }
  catch (e) {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
  }
  await load()
}

// ---- moving it to another stage ----
const moving = ref<Move | null>(null)
const note = ref('')
const moveOpen = computed({ get: () => !!moving.value, set: (v: boolean) => { if (!v) moving.value = null } })
const reason = ref('')
const reasonError = ref<string | undefined>()
function choose(move: Move) {
  note.value = ''
  reason.value = ''
  reasonError.value = undefined
  many.value = false
  moving.value = move
}
// ---- one move on several responses ----
// Rows are chosen by id and the choice is dropped when the rows change, so a move never reaches a
// row that is no longer on screen. The moves offered are those of the stage every chosen row is in.
const chosen = ref<Record<string, boolean>>({})
// A refresh keeps the ticks of rows still on screen, so a move that failed can be tried again.
watch(() => data.value?.rows, (rows) => { chosen.value = Object.fromEntries((rows ?? []).filter(r => chosen.value[r.id]).map(r => [r.id, true])) })
const canMoveMany = computed(() => (data.value?.stages ?? []).some(s => s.moves.length))
const chosenRows = computed(() => (data.value?.rows ?? []).filter(r => chosen.value[r.id]))
function choosing(id: string, on: boolean) {
  const { [id]: _, ...rest } = chosen.value
  chosen.value = on ? { ...rest, [id]: true } : rest
}
const allChosen = computed(() => chosenRows.value.length === 0 ? false : chosenRows.value.length === data.value!.rows.length ? true : 'indeterminate' as const)
function chooseAll(on: boolean) {
  chosen.value = on ? Object.fromEntries((data.value?.rows ?? []).map(r => [r.id, true])) : {}
}
const sharedMoves = computed(() => {
  const keys = new Set(chosenRows.value.map(r => r.stage?.key ?? null))
  return keys.size === 1 ? data.value?.stages.find(s => s.key === [...keys][0])?.moves ?? [] : null
})
const many = ref(false)
// What the move's actions would do with this response, asked for as the dialog opens: the award an
// approval would issue, and anything in its way. Several at once are not previewed.
interface Preview { action: string, label: string, lines?: { label: string, value: string }[], warnings?: string[], blocked?: string, skipped?: 'slot' }
const previews = ref<Preview[]>([])
watch([moving, many], async ([move, several]) => {
  previews.value = []
  if (!move || several || !one.value) return
  const key = move.key
  const got = await $api<{ previews: Preview[] }>(`/api/forms/forms/${formId.value}/responses/${one.value.response.id}/preview` as string, { query: { move: key } }).catch(() => null)
  if (moving.value?.key === key && !many.value) previews.value = got?.previews ?? []
})
function chooseMany(move: Move) {
  choose(move)
  many.value = true
}
async function moveMany() {
  const picked = moving.value!
  const ids = chosenRows.value.map(r => r.id)
  try {
    const done = await $api<{ moved: number, skipped: { reference: string | null, reason: string }[] }>(`/api/forms/forms/${formId.value}/responses/move` as string, { method: 'POST', body: { responses: ids, move: picked.key, note: note.value.trim() || null, reason: reason.value.trim() || null } })
    const left = done.skipped.map(s => s.reference ? `${s.reference}: ${s.reason}` : s.reason).join(' ')
    toast.add({
      title: done.moved ? t('forms.screens.responses.moved-many', { count: done.moved, stage: picked.to }) : t('forms.screens.responses.moved-none'),
      description: done.skipped.length ? t('forms.screens.responses.left-many', { count: done.skipped.length, why: left }) : undefined,
      color: done.skipped.length ? 'warning' : 'success',
    })
    if (!done.skipped.length) chosen.value = {}
  }
  catch (e) {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
  }
  moving.value = null
  await refresh()
}
async function move() {
  if (!moving.value) return
  if (many.value) {
    reasonError.value = moving.value.needsReason && !reason.value.trim() ? t('forms.screens.responses.reason-needed') : undefined
    if (!reasonError.value) await moveMany()
    return
  }
  if (!one.value) return
  // A decision that must carry a reason says so beside the box, and nothing is sent without one.
  reasonError.value = moving.value.needsReason && !reason.value.trim() ? t('forms.screens.responses.reason-needed') : undefined
  if (reasonError.value) return
  try {
    await $api(`/api/forms/forms/${formId.value}/responses/${one.value.response.id}/move` as string, { method: 'POST', body: { move: moving.value.key, note: note.value.trim() || null, reason: reason.value.trim() || null } })
    toast.add({ title: t('forms.screens.responses.moved', { reference: one.value.response.reference, stage: moving.value.to }), color: 'success' })
    moving.value = null
  }
  catch (e) {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
    moving.value = null
  }
  await Promise.all([load(), refresh()])
}
/** What the reviewing says against a decision about to be made: not enough reviews in, or a vote that went the other way. */
const decisionWarning = computed(() => {
  const move = moving.value
  const review = one.value?.review
  if (!move?.decision || many.value || !review?.open) return undefined
  if (review.quorum !== null && !review.quorate) return t('forms.screens.review.warn-quorum', { done: review.submitted, n: review.quorum })
  if (review.submitted < review.assigned && !review.released) return t('forms.screens.review.warn-waiting', { done: review.submitted, of: review.assigned })
  if (review.tally && move.toKind === 'approved' && !review.tally.passed) return t('forms.screens.review.warn-not-passed')
  if (review.tally && move.toKind === 'declined' && review.tally.passed) return t('forms.screens.review.warn-passed')
  return undefined
})
const open = (id: string) => router.replace({ query: { ...route.query, open: id } })
const openTo = (id: string) => router.resolve({ query: { ...route.query, open: id } }).fullPath
const close = () => router.replace({ query: { ...route.query, open: undefined } })
// Who sent the open response: the name the table has for it, or the address it came with.
const openFrom = computed(() => data.value?.rows.find(r => r.id === openId.value)?.who || one.value?.response.respondentEmail || '')
// The moves a response has taken, oldest first; a note sent with one reads under who made it.
const timeline = computed(() => (one.value?.history ?? []).map(h => ({
  title: h.from === null ? t('forms.screens.responses.arrived', { stage: h.to }) : h.withdrawn ? t('forms.screens.responses.withdrawn-by-host', { stage: h.to }) : t('forms.screens.responses.went', { move: h.move, stage: h.to }),
  date: dateTime(h.at),
  description: [h.by ? t('forms.screens.responses.by', { who: h.by }) : '', h.note ? t('forms.screens.responses.history-note', { note: h.note }) : ''].filter(Boolean).join('\n') || undefined,
  icon: h.from === null ? 'i-lucide-inbox' : h.withdrawn ? 'i-lucide-undo-2' : 'i-lucide-arrow-right',
})))
const panel = computed({ get: () => !!openId.value, set: (v: boolean) => { if (!v) close() } })
</script>

<template>
  <PageFrame
    :title="data?.form.title ?? t('forms.screens.responses.title')"
    :description="data && (data.total || filtered) ? t('forms.screens.responses.count', { count: data.total }) : undefined"
    width="full"
    :trail="[{ label: t('forms.navigation.forms.label'), to: '/console/forms' }]"
  >
    <template
      v-if="data?.canExport"
      #primary
    >
      <UButton
        :label="t('forms.screens.responses.export')"
        icon="i-lucide-download"
        color="neutral"
        variant="outline"
        :to="exportUrl"
        external
        target="_blank"
      />
    </template>
    <template #toolbar>
      <div class="flex min-w-0 flex-1 flex-col gap-1 py-1">
        <FormsTabs
          :form-id="formId"
          current="responses"
          :build="!!data?.form.canEdit"
          :history="!!data?.form.canEdit && !!data?.form.published"
        />
        <div
          v-if="hasAny"
          class="flex min-w-0 flex-wrap items-center gap-2"
        >
          <component
            :is="phone ? UDrawer : UPopover"
            v-model:open="filtering"
            v-bind="phone ? { direction: 'bottom', title: t('core.list.filters'), description: t('core.list.filters-description') } : { content: { align: 'start' } }"
          >
            <UButton
              :label="filterCount ? t('core.list.filters-on', { count: filterCount }) : t('core.list.filters')"
              icon="i-lucide-sliders-horizontal"
              color="neutral"
              variant="outline"
              aria-haspopup="dialog"
            />
            <template #content>
              <div
                class="w-full space-y-4 p-4 sm:w-96"
                role="group"
                :aria-label="t('core.list.filters')"
              >
                <div class="grid grid-cols-2 gap-3">
                  <UFormField :label="t('forms.screens.responses.from-date')">
                    <FieldDate v-model="from" />
                  </UFormField>
                  <UFormField :label="t('forms.screens.responses.to-date')">
                    <FieldDate v-model="to" />
                  </UFormField>
                </div>
                <UFormField
                  v-if="stageItems.length"
                  :label="t('forms.screens.responses.stage')"
                >
                  <USelect
                    v-model="stage"
                    :items="stageItems"
                    :placeholder="t('forms.screens.responses.any-stage')"
                  />
                </UFormField>
                <UFormField :label="t('forms.screens.responses.where')">
                  <USelect
                    v-model="question"
                    :items="questionItems"
                    :placeholder="t('forms.screens.responses.any-answer')"
                  />
                </UFormField>
                <UFormField
                  v-if="view.question"
                  :label="t('forms.screens.responses.is')"
                  :help="t('forms.screens.responses.is-help')"
                >
                  <UInput
                    v-model="typed"
                    @change="show({ value: typed.trim() || undefined })"
                  />
                </UFormField>
                <div class="flex items-center justify-between gap-2 border-t border-default pt-3">
                  <UButton
                    color="neutral"
                    variant="link"
                    :label="t('core.list.clear-all')"
                    :disabled="!filtered"
                    @click="router.replace({ query: {} })"
                  />
                  <UButton
                    :label="t('core.list.done')"
                    @click="filtering = false"
                  />
                </div>
              </div>
            </template>
          </component>
          <UDropdownMenu
            v-if="columnItems.length > 1 && !phone"
            :items="columnItems"
            :ui="{ content: 'max-h-96 overflow-y-auto' }"
          >
            <UButton
              :label="hidden.length ? t('forms.screens.responses.columns-n', { shown: columnItems.length - hidden.length, of: columnItems.length }) : t('forms.screens.responses.columns')"
              icon="i-lucide-columns-3"
              color="neutral"
              variant="outline"
            />
          </UDropdownMenu>
          <UButton
            v-if="filtered"
            :label="t('forms.screens.responses.clear')"
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            @click="router.replace({ query: {} })"
          />
        </div>
      </div>
    </template>

    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.rows.length"
        icon="i-lucide-inbox"
        :title="filtered ? t('forms.screens.responses.none-match') : t('forms.screens.responses.none')"
        :description="filtered ? undefined : t(data?.form.status === 'draft' ? 'forms.screens.responses.none-draft' : 'forms.screens.responses.none-help')"
      >
        <template
          v-if="!filtered && data?.form.status === 'draft' && data.form.canEdit"
          #actions
        >
          <UButton
            :label="t('forms.screens.responses.to-builder')"
            icon="i-lucide-pencil-ruler"
            color="neutral"
            variant="outline"
            :to="`/console/forms/${formId}`"
          />
        </template>
      </EmptyState>
      <div
        v-else
        class="space-y-4"
      >
        <div
          v-if="chosenRows.length"
          class="flex flex-wrap items-center gap-2"
          role="group"
          :aria-label="t('forms.screens.responses.chosen', { count: chosenRows.length })"
        >
          <span class="text-sm font-medium">{{ t('forms.screens.responses.chosen', { count: chosenRows.length }) }}</span>
          <UButton
            v-for="m in sharedMoves ?? []"
            :key="m.key"
            :label="m.label"
            size="sm"
            :color="m.toKind === 'declined' ? 'error' : 'neutral'"
            variant="subtle"
            @click="chooseMany(m)"
          />
          <span
            v-if="!sharedMoves?.length"
            class="text-sm text-muted"
          >{{ t(sharedMoves ? 'forms.screens.responses.no-moves' : 'forms.screens.responses.mixed-stages') }}</span>
          <UButton
            :label="t('forms.screens.responses.choose-none')"
            size="sm"
            color="neutral"
            variant="ghost"
            @click="chosen = {}"
          />
        </div>
        <TableOrList
          :rows="rows"
          :columns="columns"
          :label="t('forms.screens.responses.title')"
        >
          <template #item="{ row }">
            <RecordListItem
              :to="openTo(row.id)"
              :name="row.who || row.reference"
            >
              <template #description>
                <span class="block">{{ row.who ? `${row.reference} · ${row.sent}` : row.sent }}</span>
                <StatusBadge
                  v-if="row.stage"
                  class="mt-1"
                  :tone="formsStageTone(row.stage.kind)"
                  :label="row.stage.name"
                />
              </template>
            </RecordListItem>
          </template>
          <template #select-header>
            <UCheckbox
              :model-value="allChosen"
              :aria-label="t('forms.screens.responses.choose-all')"
              @update:model-value="chooseAll($event === true)"
            />
          </template>
          <template #select-cell="{ row }">
            <UCheckbox
              :model-value="!!chosen[row.original.id]"
              :aria-label="t('forms.screens.responses.choose', { reference: row.original.reference })"
              @update:model-value="choosing(row.original.id, $event === true)"
            />
          </template>
          <template #reference-cell="{ row }">
            <UButton
              :label="row.original.reference"
              variant="link"
              class="p-0 font-mono"
              :aria-label="t('forms.screens.responses.open', { reference: row.original.reference })"
              @click="open(row.original.id)"
            />
          </template>
          <template #stage-cell="{ row }">
            <StatusBadge
              v-if="row.original.stage"
              :tone="formsStageTone(row.original.stage.kind)"
              :label="row.original.stage.name"
            />
          </template>
        </TableOrList>
        <UPagination
          v-if="data.total > data.pageSize"
          v-model:page="page"
          :total="data.total"
          :items-per-page="data.pageSize"
        />
      </div>
    </DataBoundary>

    <USlideover
      v-model:open="panel"
      :title="one ? t('forms.screens.responses.one', { reference: one.response.reference }) : t('forms.screens.responses.title')"
      :description="one ? t('forms.screens.responses.one-sent', { when: dateTime(one.response.submittedAt), n: one.response.version }) : undefined"
    >
      <template #body>
        <div
          v-if="one"
          class="space-y-4"
        >
          <UAlert
            v-if="one.restricted"
            color="neutral"
            variant="subtle"
            icon="i-lucide-lock"
            :title="t('forms.screens.responses.restricted-title')"
            :description="data?.canReadSpecial ? t('forms.screens.responses.restricted-open') : t('forms.screens.responses.restricted-shut')"
            :actions="data?.canReadSpecial ? [{ label: t('forms.screens.responses.reveal'), color: 'neutral', variant: 'outline', loading: opening, onClick: () => { load(true) } }] : undefined"
          />
          <p
            v-if="openFrom"
            class="text-sm"
          >
            <span class="font-medium">{{ t('forms.screens.responses.from') }}:</span> {{ openFrom }}
          </p>
          <p
            v-if="one.about"
            class="text-sm"
          >
            <span class="font-medium">{{ t(one.about.label) }}{{ one.about.name ? ':' : '' }}</span>
            <template v-if="one.about.name">
              {{ ' ' }}{{ one.about.name }}
            </template>
          </p>
          <section
            v-if="one.stage"
            class="space-y-3"
            :aria-label="t('forms.screens.responses.stage')"
          >
            <div class="flex flex-wrap items-center gap-2">
              <StatusBadge
                :tone="formsStageTone(one.stage.kind)"
                :label="one.stage.name"
              />
              <UButton
                v-for="m in one.moves"
                :key="m.key"
                :label="m.label"
                size="sm"
                color="neutral"
                variant="outline"
                @click="choose(m)"
              />
            </div>
            <p
              v-if="one.stage.note"
              class="text-sm text-muted"
            >
              {{ t('forms.screens.responses.note-sent', { note: one.stage.note }) }}
            </p>
          </section>
          <section
            v-if="one.review"
            class="space-y-3 rounded-md border border-default p-3"
            :aria-label="t('forms.screens.review.title')"
          >
            <h3 class="text-sm font-medium text-muted">
              {{ t(one.review.open ? 'forms.screens.review.in-stage' : 'forms.screens.review.was-in-stage', { stage: one.review.stage }) }}
            </h3>
            <FormsReviewResult
              :result="one.review"
              :mode="one.review.mode"
              :released="one.review.released"
            />
            <p
              v-if="one.review.conflicted"
              class="text-sm text-muted"
            >
              {{ t('forms.screens.review.conflicts', { n: one.review.conflicted }) }}
            </p>
            <UButton
              v-if="one.review.canRelease"
              :label="t('forms.screens.review.release')"
              icon="i-lucide-eye"
              size="sm"
              color="neutral"
              variant="outline"
              loading-auto
              @click="release"
            />
          </section>
          <p
            v-if="one.decision?.reason"
            class="text-sm"
          >
            <span class="font-medium">{{ t('forms.screens.responses.reason-kept') }}</span>
            {{ one.decision.reason }}
          </p>
          <section
            v-if="one.actions.length"
            class="space-y-2"
          >
            <h3 class="text-sm font-medium text-muted">
              {{ t('forms.screens.actions.title') }}
            </h3>
            <ul class="space-y-2 text-sm">
              <li
                v-for="run in one.actions"
                :key="run.id"
                class="space-y-1"
              >
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-medium">{{ run.label ? t(run.label) : run.action }}</span>
                  <StatusBadge
                    :tone="runTone[run.state]"
                    :label="t(`forms.screens.actions.state.${run.state}`)"
                  />
                  <UButton
                    v-if="run.canRunAgain"
                    color="neutral"
                    variant="outline"
                    size="xs"
                    :label="t('forms.screens.actions.run-again')"
                    @click="runAgain(run.id)"
                  />
                </div>
                <span
                  v-if="run.state === 'failed' && run.detail"
                  class="block text-muted"
                >{{ run.detail }}</span>
                <span
                  v-else-if="run.state === 'skipped'"
                  class="block text-muted"
                >{{ run.detail && run.detail !== 'slot' ? run.detail : t('forms.screens.actions.skipped-slot') }}</span>
                <ULink
                  v-if="run.record"
                  :to="run.record.to"
                  class="block text-primary"
                >{{ run.record.title }}</ULink>
              </li>
            </ul>
          </section>
          <UFormField
            v-if="one.revisions > 1"
            :label="t('forms.screens.responses.revision')"
            :help="one.revision > 1 ? t('forms.screens.responses.revision-help') : undefined"
          >
            <USelect
              v-model="revision"
              :items="revisionItems"
              class="min-w-48"
            />
          </UFormField>
          <div
            v-if="one.marking"
            class="flex flex-wrap items-center gap-2"
          >
            <span class="font-medium">{{ t('forms.screens.marking.score', { score: one.marking.score, outOf: one.marking.outOf }) }}</span>
            <StatusBadge
              v-if="one.marking.passed !== null"
              :tone="one.marking.passed ? 'success' : 'neutral'"
              :label="t(one.marking.passed ? 'forms.screens.marking.passed' : 'forms.screens.marking.not-passed-staff')"
            />
          </div>
          <FormsAnswers
            :definition="one.definition"
            :answers="one.answers"
            :changed="one.changed"
            :calculated="one.calculated"
            :marks="one.marking ? Object.fromEntries(one.marking.perQuestion.map(m => [m.questionId, m])) : null"
          />
          <section
            v-if="one.history.length"
            class="space-y-2"
          >
            <h3 class="text-sm font-medium text-muted">
              {{ t('forms.screens.responses.history') }}
            </h3>
            <UTimeline
              :items="timeline"
              color="neutral"
              size="xs"
              :ui="{ description: 'whitespace-pre-line' }"
            />
          </section>
        </div>
        <UProgress
          v-else
          size="xs"
        />
      </template>
    </USlideover>

    <UModal
      v-model:open="moveOpen"
      :title="moving?.label"
      :description="moving ? many ? t('forms.screens.responses.move-help-many', { count: chosenRows.length, stage: moving.to }) : t('forms.screens.responses.move-help', { stage: moving.to }) : undefined"
    >
      <template #body>
        <UAlert
          v-if="decisionWarning"
          class="mb-4"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="decisionWarning"
          :description="t('forms.screens.review.warn-help')"
        />
        <section
          v-for="preview in previews"
          :key="preview.action"
          class="mb-4 space-y-2 rounded-md border border-default p-3 text-sm"
        >
          <h3 class="font-medium">
            {{ t('forms.screens.actions.preview', { action: t(preview.label) }) }}
          </h3>
          <UAlert
            v-if="preview.skipped || preview.blocked"
            color="warning"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            :title="t('forms.screens.actions.preview-blocked')"
            :description="preview.blocked ? phrase(preview.blocked) : t('forms.screens.actions.skipped-slot')"
          />
          <template v-else>
            <dl
              v-if="preview.lines?.length"
              class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1"
            >
              <template
                v-for="line in preview.lines"
                :key="line.label"
              >
                <dt class="text-muted">
                  {{ phrase(line.label) }}
                </dt>
                <dd>{{ line.value }}</dd>
              </template>
            </dl>
            <UAlert
              v-for="warning in preview.warnings ?? []"
              :key="warning"
              color="warning"
              variant="subtle"
              icon="i-lucide-triangle-alert"
              :title="phrase(warning)"
            />
          </template>
        </section>
        <UFormField
          v-if="moving?.decision"
          class="mb-4"
          :label="t('forms.screens.responses.reason')"
          :help="t('forms.screens.responses.reason-help')"
          :hint="moving.needsReason ? undefined : t('forms.screens.details.optional')"
          :error="reasonError"
        >
          <UTextarea
            v-model="reason"
            :rows="3"
            autoresize
          />
        </UFormField>
        <UFormField
          :label="t('forms.screens.responses.note')"
          :help="t(moving?.toKind === 'returned' ? 'forms.screens.responses.note-help' : 'forms.screens.responses.note-help-plain')"
          :hint="t('forms.screens.details.optional')"
        >
          <UTextarea
            v-model="note"
            :rows="4"
            autoresize
          />
        </UFormField>
      </template>
      <template #footer>
        <UButton
          :label="t('forms.screens.publish.cancel')"
          color="neutral"
          variant="ghost"
          @click="moving = null"
        />
        <UButton
          :label="moving?.label"
          loading-auto
          @click="move"
        />
      </template>
    </UModal>
  </PageFrame>
</template>
