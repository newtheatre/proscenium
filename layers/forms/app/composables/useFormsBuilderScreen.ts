// Everything the builder's parts share once its form has loaded, whether it is drawn as a page
// (pages/console/forms/[id]) or as a layer over the page that needs the form (FormsBuilderLayer):
// the builder itself, which view and window is open, the problems, the badges and the menus.
// The host calls it once and its parts read it through `useFormsScreen()`.
import type { ComputedRef, Ref } from 'vue'
import type { DropdownMenuItem } from '@nuxt/ui'
import { find } from '../../shared/builder/edit'
import { questionsOf, withRespondent, type Answers } from '../../shared/engine'
import { formsPlaceName, formsPlaceToAsk, formsTermsState } from '../utils/forms-terms'
import { FORM_BUILDER, useFormBuilder, type BuilderData, type BuilderForm, type FormBuilder } from './useFormBuilder'

const FORMS_SCREEN = Symbol('forms.screen')
type Status = 'draft' | 'live' | 'paused' | 'closed' | 'archived'
type Tone = 'neutral' | 'success' | 'info' | 'warning'
type Windows = { publishing: boolean, json: boolean, settings: boolean, sharing: boolean, stages: boolean, templating: boolean }
export interface FormsPublished { number: number, shared: boolean, terms?: { opensAt: number | null, closesAt: number | null, status: string } }

interface ScreenOptions {
  /** Drawn over another page: Open in Forms joins the menu, and a first publish in a place says where the form now is in place of a toast. */
  layer?: boolean
  /** Starts again from what the server has, when somebody else has changed the form. */
  reload: () => void
  /** Closes the layer, from what a first publish says. */
  close?: () => void
}

// What stops publishing that is not in the definition: a form that asks for personal answers must say how long it keeps them.
const PERSONAL = ['personal', 'free-text', 'special']

export function useFormsBuilderScreen(data: () => BuilderData, changed: () => void, options: ScreenOptions) {
  const { t } = useT()
  const asksWho = () => data().form.mode === 'submission' && !data().form.anonymous
  const builder = useFormBuilder(data(), () => data().fields, asksWho)
  provide(FORM_BUILDER, builder)
  const form = computed(() => data().form)
  // Switching "Record who answers" puts the respondent item on the draft, or takes it away.
  watch(asksWho, asks => builder.apply(withRespondent(builder.definition.value, asks)))

  const view = ref<'build' | 'preview'>('build')
  // The preview answers as somebody signed out, who is asked their address; switched off, as somebody signed in.
  const preview = reactive({ width: 'desktop' as 'phone' | 'desktop', guest: true, answers: {} as Answers })
  const windows = reactive<Windows>({ publishing: false, json: false, settings: false, sharing: false, stages: false, templating: false })
  // A problem with a move opens the Stages window on its Moves tab.
  const stagesTab = ref<'stages' | 'moves'>('stages')
  provide(FORMS_SETTINGS, () => { windows.settings = true })
  const selectedName = computed(() => {
    const at = builder.selected.value
    if (at === FORMS_START || at === FORMS_END) return t(at === FORMS_START ? 'forms.screens.ends.start' : 'forms.screens.ends.end')
    const found = at ? find(builder.definition.value, at) : null
    if (!found && builder.definition.value.calculations?.some(c => c.id === at)) return t('forms.screens.calculations.one')
    if (!found) return t(at ? 'forms.screens.endings.one' : 'forms.screens.details.title')
    return t(found.kind === 'page' ? 'forms.screens.details.kind-page' : `forms.screens.details.kind-${found.item.kind}`)
  })
  // Custom fields are filled in on their record: nobody is sent them, and they have no stages.
  const fields = computed(() => form.value.mode === 'record')
  useLeaveGuard(builder)

  const problems = useProblems({ data, builder, fields, view, windows, stagesTab })
  const badges = useBadges(data, form, fields)
  // A first publish of a draft started for a record asks how it is offered there (part 17).
  const place = computed(() => formsPlaceToAsk(data().places, { first: form.value.liveVersion === null, record: fields.value }))
  const { setStatus, life } = useLife(form, fields, changed)
  const { published, outcome } = usePublished({ data, form, fields, windows, changed, layer: !!options.layer })
  const menus = useMenus({ data, form, fields, windows, life, live: badges.live, unshared: badges.unshared, layer: !!options.layer })

  const screen = { data, builder, form, fields, view, windows, stagesTab, selectedName, ...problems, ...badges, place, setStatus, published, outcome, ...menus, asksWho, changed, preview, layer: !!options.layer, reload: options.reload, close: options.close }
  provide(FORMS_SCREEN, screen)
  return screen
}

export type FormsBuilderScreen = ReturnType<typeof useFormsBuilderScreen>
/** The screen of the builder this part is drawn in. */
export const useFormsScreen = (): FormsBuilderScreen => inject<FormsBuilderScreen>(FORMS_SCREEN)!

/** Leaving by any route saves the last change first; closing the tab asks while one is unsaved. */
function useLeaveGuard(builder: FormBuilder) {
  defineShortcuts({ meta_z: () => builder.undo(), meta_shift_z: () => builder.redo() })
  onBeforeRouteLeave(() => builder.flush())
  function leaving(event: BeforeUnloadEvent) {
    if (builder.state.value === 'saved') return
    builder.flush()
    event.preventDefault()
  }
  onMounted(() => window.addEventListener('beforeunload', leaving))
  onBeforeUnmount(() => window.removeEventListener('beforeunload', leaving))
}

function useProblems(input: { data: () => BuilderData, builder: FormBuilder, fields: ComputedRef<boolean>, view: Ref<'build' | 'preview'>, windows: Windows, stagesTab: Ref<'stages' | 'moves'> }) {
  const { t } = useT()
  const { data, builder, fields, windows } = input
  const problems = computed<{ level: 'error' | 'warning', code: string, at: string, params?: Record<string, string> }[]>(() => {
    const needs = !fields.value && data().requireRetention && data().form.retentionDays === null
      && questionsOf(builder.definition.value).some(q => PERSONAL.includes(q.question.dataClass))
    return [...(needs ? [{ level: 'error' as const, code: 'retention-needed', at: 'settings' }] : []), ...builder.problems.value]
  })
  const errors = computed(() => problems.value.filter(p => p.level === 'error').length)
  const problemName = (at: string) => at === 'settings' ? t('forms.screens.settings.title') : formsProblemName(builder.definition.value, at, t)
  function goTo(at: string) {
    if (at === 'settings') return void (windows.settings = true)
    input.view.value = 'build'
    if (at.startsWith('stage:') || at.startsWith('move:')) {
      input.stagesTab.value = at.startsWith('move:') ? 'moves' : 'stages'
      return void (windows.stages = true)
    }
    builder.select(at)
  }
  return { problems, errors, problemName, goTo }
}

function useBadges(data: () => BuilderData, form: ComputedRef<BuilderForm>, fields: ComputedRef<boolean>) {
  const { t } = useT()
  // Published but offered to nobody yet, and whether the live version is taking answers at all.
  const unshared = computed(() => !fields.value && form.value.liveVersion !== null && data().shared === false && form.value.status === 'live')
  const taking = computed(() => fields.value || (form.value.status === 'live' && !unshared.value))
  const live = computed(() => !fields.value && form.value.liveVersion !== null)
  const badges = computed<{ tone: Tone, label: string }[]>(() => [
    form.value.liveVersion === null
      ? { tone: 'neutral', label: t('core.states.draft') }
      : { tone: taking.value ? 'success' : 'info', label: t(taking.value ? 'forms.screens.builder.version' : 'forms.screens.builder.version-only', { n: form.value.liveVersion }) },
    ...(unshared.value ? [{ tone: 'warning' as const, label: t('forms.screens.builder.not-shared') }] : []),
    ...(fields.value ? [{ tone: 'info' as const, label: t('forms.screens.fields.badge') }] : []),
    ...(form.value.status === 'archived' || (fields.value && form.value.status === 'closed') ? [{ tone: 'neutral' as const, label: t(form.value.status === 'archived' ? 'core.states.archived' : 'forms.screens.status.closed') }] : []),
  ])
  // On a phone the Open control already says the form is live, so its version badge gives way.
  const phoneBadges = computed(() => live.value && !unshared.value && form.value.status !== 'archived' ? badges.value.slice(1) : badges.value)
  return { unshared, live, badges, phoneBadges }
}

/** Closing, opening again and archiving. */
function useLife(form: ComputedRef<BuilderForm>, fields: ComputedRef<boolean>, changed: () => void) {
  const { t } = useT()
  const toast = useToast()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const undo = useUndo()
  async function setStatus(to: Status, back?: Status) {
    try {
      await $api(`/api/forms/forms/${form.value.id}/status` as string, { method: 'POST', body: { to } })
      undo.offer(t(`forms.screens.life.done.${to}`), back ? async () => { await setStatus(back) } : undefined)
      changed()
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
    }
  }
  /** Archiving and restoring, from the menu. Opening and closing have a control of their own; each can be undone from its toast. */
  const life = computed(() => {
    const status = form.value.status as Status
    const item = (key: string, icon: string, to: Status) => ({ label: t(`forms.screens.life.${key}`), icon, onSelect: () => { setStatus(to, status) } })
    if (status === 'closed') return [item('archive', 'i-lucide-archive', 'archived')]
    if (status === 'archived') return [item('restore', 'i-lucide-archive-restore', form.value.liveVersion === null ? 'draft' : 'closed')]
    // Custom fields have no open control, so closing them stays here.
    if (fields.value && status === 'live') return [item('close', 'i-lucide-circle-stop', 'closed')]
    return status === 'draft' ? [item('archive', 'i-lucide-archive', 'archived')] : []
  })
  return { setStatus, life }
}

/** What is said once a version is published; a first publish in a place says where the form now is. */
function usePublished(input: { data: () => BuilderData, form: ComputedRef<BuilderForm>, fields: ComputedRef<boolean>, windows: Windows, changed: () => void, layer: boolean }) {
  const { t } = useT()
  const toast = useToast()
  const { dateTime } = useDates()
  const { data, fields, windows } = input
  /** Said in the layer, which stays open, rather than in a toast that goes. */
  const outcome = ref<{ title: string, description: string } | null>(null)
  function inPlace(done: FormsPublished): string | null {
    const used = data().places[0]
    if (!used) return null
    const place = formsPlaceName(used, t)
    if (fields.value) return t('forms.screens.publish.in-place-fields', { place })
    if (!done.terms) return null
    return t(`forms.screens.publish.in-place-${formsTermsState(done.terms, Date.now())}`, { place, ...(done.terms.opensAt ? { when: dateTime(done.terms.opensAt) } : {}) })
  }
  function published(done: FormsPublished) {
    const title = t(done.shared ? 'forms.screens.publish.done-shared' : 'forms.screens.publish.done', { n: done.number })
    const placed = input.form.value.liveVersion === null ? inPlace(done) : null
    input.changed()
    if (placed && input.layer) outcome.value = { title, description: placed }
    else toast.add({ title, description: placed ?? undefined, color: 'success' })
    // A form shared as it is first published has its address shown to copy.
    if (done.shared) windows.sharing = true
    // Fields started where they belong are already attached there (part 17).
    if (fields.value && !data().places.length) toast.add({ title: t('forms.screens.fields.published'), color: 'info' })
  }
  return { published, outcome }
}

function useMenus(input: { data: () => BuilderData, form: ComputedRef<BuilderForm>, fields: ComputedRef<boolean>, windows: Windows, life: ComputedRef<DropdownMenuItem[]>, live: ComputedRef<boolean>, unshared: ComputedRef<boolean>, layer: boolean }) {
  const { t } = useT()
  const { windows, fields, live, unshared } = input
  // From a tablet up sharing has a button of its own, so the menu leaves it out.
  const roomy = useScreenQuery('(min-width: 768px)')
  const more = computed<DropdownMenuItem[][]>(() => [[
    ...(!live.value || unshared.value || roomy.value ? [] : [{ label: t('forms.screens.link.title'), icon: 'i-lucide-share-2', onSelect: () => { windows.sharing = true } }]),
    { label: t('forms.screens.settings.title'), icon: 'i-lucide-settings-2', onSelect: () => { windows.settings = true } },
    ...(fields.value ? [] : [{ label: t('forms.screens.stages.title'), icon: 'i-lucide-git-branch', onSelect: () => { windows.stages = true } }]),
    { label: t('forms.screens.json.title'), icon: 'i-lucide-file-json', onSelect: () => { windows.json = true } },
    ...(input.data().canSaveTemplate ? [{ label: t('forms.screens.templates.save'), icon: 'i-lucide-copy-plus', onSelect: () => { windows.templating = true } }] : []),
  ], input.life.value, input.layer ? [{ label: t('forms.screens.layer.open-in-forms'), icon: 'i-lucide-square-arrow-out-up-right', to: `/console/forms/${input.form.value.id}` }] : []].filter(group => group.length))
  // Publish leads; a form published and not yet shared has Share beside it, folded into a menu on a phone.
  const actions = computed(() => [
    { label: t('forms.screens.publish.button'), icon: 'i-lucide-send', onSelect: () => { windows.publishing = true } },
    ...(unshared.value ? [{ label: t('forms.screens.link.share'), icon: 'i-lucide-share-2', onSelect: () => { windows.sharing = true } }] : []),
  ])
  return { more, actions }
}
