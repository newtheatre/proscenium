// The builder's state (FB-201): the draft definition, every step for undo and redo, what is
// selected, and saving. Each edit replaces the definition with a new one; a change is saved within
// two seconds with no Save button, and a save from a stale revision stops saving and says so.
import type { ComputedRef, InjectionKey, Ref, ShallowRef } from 'vue'
import { checkDefinition, type Condition, type Definition, type Problem, type Question } from '../../shared/engine'
import { change, earlier, find } from '../../shared/builder/edit'

export interface BuilderForm { id: string, slug: string, title: string, mode: string, status: string, anonymous: boolean, allowEdits: boolean, retentionDays: number | null, retentionDeclinedDays: number | null, liveVersion: number | null, archivedAt: number | null }
export interface PublishedField { questionId: string, key: string, type: string, dataClass: string, retired: boolean }
interface BuilderInput { key: string, label: string, required: boolean, types?: string[] }
/** An input with `fields` is filled by a repeating group, each field by a question inside it. */
export interface BuilderAction { key: string, label: string, slot: string | null, inputs: (BuilderInput & { fields?: BuilderInput[] })[] }
export interface BuilderData {
  today: string | null
  requireRetention?: boolean
  shared?: boolean
  /** Where the form is attached, by slot (part 17). */
  places: { slot: string, label: string, subject: string, name: string | null, module: string, to: string | null }[]
  /** Whether this person may read the form's responses, which decides the Responses tab. */
  canRead?: boolean
  form: BuilderForm
  draft: { definition: Definition, editRevision: number, editedBy: string | null, updatedAt: number }
  fields: PublishedField[]
  /** For the stages editor: roles whose holders can review, and the names of people a stage names. */
  reviewers?: { roles: { id: string, name: string }[], people: Record<string, string> }
  /** Where a "record from a source" question may choose from now. */
  sources?: { key: string, label: string, people: boolean }[]
  actions?: BuilderAction[]
  /** Whether this person may save the form as a template for the theatre. */
  canSaveTemplate?: boolean
  /** Whether this person may set correct answers, points and the pass mark (FB-513). */
  canMark?: boolean
  versions: { id: string, number: number, publishedAt: number }[]
}
export type SaveState = 'saved' | 'waiting' | 'saving' | 'stale' | 'failed'

const SAVE_AFTER = 800 // not-policy: milliseconds of quiet before a save, inside the specification's two seconds
const MERGE_WITHIN = 1500 // not-policy: typing in one field within this many milliseconds is one undo step
const MOST_STEPS = 200 // not-policy: undo steps kept in a session

export interface FormBuilder {
  definition: ShallowRef<Definition>
  revision: Ref<number>
  state: Ref<SaveState>
  failure: Ref<string | null>
  selected: Ref<string | null>
  /** Custom fields, filled in on their record: nobody is greeted, thanked or asked to send. */
  record: boolean
  pageId: Ref<string>
  problems: ComputedRef<Problem[]>
  problemsAt: ComputedRef<Map<string, Problem[]>>
  published: ComputedRef<Map<string, PublishedField>>
  sources: ComputedRef<{ key: string, label: string, people: boolean }[]>
  /** What other modules can do when a response takes a move. */
  actions: ComputedRef<BuilderAction[]>
  /** Whether correct answers and the pass mark are shown and may be changed. */
  canMark: boolean
  canUndo: ComputedRef<boolean>
  canRedo: ComputedRef<boolean>
  /** Replaces the definition. Edits with the same `merge` name close together are one undo step. */
  apply: (next: Definition, merge?: string) => void
  undo: () => void
  redo: () => void
  select: (id: string | null) => void
  /** Saves now, if there is anything to save, and resolves when the server has it. */
  flush: () => Promise<void>
}
export const FORM_BUILDER: InjectionKey<FormBuilder> = Symbol('forms.builder')
export const useBuilder = (): FormBuilder => inject(FORM_BUILDER)!

/** What each part of the details panel edits through: the selection, the questions before it, and its edits. */
export function useFormsDetails() {
  const builder = useBuilder()
  const def = computed(() => builder.definition.value)
  const found = computed(() => builder.selected.value ? find(def.value, builder.selected.value) : null)
  const before = computed(() => builder.selected.value ? earlier(def.value, builder.selected.value) : [])
  /** Edits the selected thing. `field` names the edit, so typing in one box is one undo step. */
  function edit<T>(fn: (target: T) => void, field?: string) {
    const id = builder.selected.value
    if (id) builder.apply(change(def.value, id, fn), field ? `${id}:${field}` : undefined)
  }
  const setQ = <K extends keyof Question>(key: K, value: Question[K] | undefined, typing = false) => edit<Question>((q) => {
    if (value === undefined) Reflect.deleteProperty(q, key)
    else q[key] = value
  }, typing ? key : undefined)
  const condition = (c: Condition | undefined) => c ? formsConditionSentence(c, def.value) : ''
  return { builder, def, found, before, edit, setQ, condition }
}

/** `asks`: whether the form records who answers now, so its draft must ask a guest's address once. */
export function useFormBuilder(data: BuilderData, fields: () => PublishedField[], asks: () => boolean): FormBuilder {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const definition = shallowRef<Definition>(data.draft.definition)
  const revision = ref(data.draft.editRevision)
  const state = ref<SaveState>('saved')
  const failure = ref<string | null>(null)
  const selected = ref<string | null>(null)
  const pageId = ref(definition.value.pages[0]!.id)
  const past = shallowRef<Definition[]>([])
  const future = shallowRef<Definition[]>([])
  let lastMerge: { name: string, at: number } | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let running: Promise<void> | null = null
  let dirty = false

  async function save(): Promise<void> {
    if (state.value === 'stale') return
    while (dirty) {
      dirty = false
      state.value = 'saving'
      try {
        const saved = await $api<{ editRevision: number }>(`/api/forms/forms/${data.form.id}/draft`, { method: 'PUT', body: { definition: definition.value, editRevision: revision.value } })
        revision.value = saved.editRevision
        failure.value = null
        if (!dirty) state.value = 'saved'
      }
      catch (e) {
        const refusal = toRefusal(e)
        failure.value = [refusal.reason, refusal.remedy].filter(Boolean).join(' ')
        state.value = refusal.code === 'forms.draft.stale' ? 'stale' : 'failed'
        // Still unsaved, so Try again and closing the layer send it again.
        dirty = state.value === 'failed'
        return
      }
    }
  }
  function flush(): Promise<void> {
    if (timer) clearTimeout(timer)
    timer = null
    running = (running ?? Promise.resolve()).then(save).finally(() => { running = null })
    return running
  }
  function changed() {
    if (state.value === 'stale') return
    dirty = true
    state.value = 'waiting'
    if (timer) clearTimeout(timer)
    timer = setTimeout(flush, SAVE_AFTER)
  }

  /** Keeps the selection and the open page on things that still exist. */
  function settle() {
    const def = definition.value
    if (selected.value && !selected.value.startsWith('form:') && !find(def, selected.value) && !def.endings?.some(e => e.id === selected.value) && !def.calculations?.some(c => c.id === selected.value)) selected.value = null
    if (!def.pages.some(p => p.id === pageId.value)) pageId.value = def.pages[0]!.id
  }
  function apply(next: Definition, merge?: string) {
    if (next === definition.value) return
    const at = Date.now()
    const merged = !!merge && lastMerge?.name === merge && at - lastMerge.at < MERGE_WITHIN
    if (!merged) past.value = [...past.value.slice(-MOST_STEPS + 1), definition.value]
    lastMerge = merge ? { name: merge, at } : null
    future.value = []
    definition.value = next
    settle()
    changed()
  }
  function step(from: ShallowRef<Definition[]>, to: ShallowRef<Definition[]>) {
    const next = from.value.at(-1)
    if (!next) return
    from.value = from.value.slice(0, -1)
    to.value = [...to.value, definition.value]
    definition.value = next
    lastMerge = null
    settle()
    changed()
  }
  function select(id: string | null) {
    selected.value = id
    const found = id ? find(definition.value, id) : null
    if (found) pageId.value = found.page.id
    // A calculation shown on a page opens that page, where its line is.
    const shownOn = definition.value.calculations?.find(c => c.id === id)?.page
    if (shownOn && definition.value.pages.some(p => p.id === shownOn)) pageId.value = shownOn
  }

  const problems = computed(() => checkDefinition(definition.value, { respondent: asks(), ...(data.sources ? { sources: data.sources.map(s => s.key) } : {}), ...(data.actions ? { actions: data.actions } : {}) }))
  const problemsAt = computed(() => {
    const map = new Map<string, Problem[]>()
    for (const p of problems.value) map.set(p.at, [...(map.get(p.at) ?? []), p])
    return map
  })
  return {
    record: data.form.mode === 'record',
    definition, revision, state, failure, selected, pageId, problems, problemsAt,
    published: computed(() => new Map(fields().map(f => [f.questionId, f]))),
    sources: computed(() => data.sources ?? []),
    actions: computed(() => data.actions ?? []),
    canMark: !!data.canMark,
    canUndo: computed(() => past.value.length > 0),
    canRedo: computed(() => future.value.length > 0),
    apply,
    undo: () => step(past, future),
    redo: () => step(future, past),
    select,
    flush,
  }
}
