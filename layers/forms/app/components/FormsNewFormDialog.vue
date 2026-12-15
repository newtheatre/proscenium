<!-- New form (FB-201, FB-208), started from one choice: blank, a template (forms', another module's or
     the theatre's own), or an exported file. The templates are asked for each time it opens. -->
<script setup lang="ts">
interface Template { key: string, name: string, description: string | null, own: boolean, anonymous: boolean, questions: number, mode: 'submission' | 'record' | null }

const open = defineModel<boolean>('open', { default: false })
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const BLANK = '-'
const FILE = '+file' // not-policy: a choice no template key can be
const state = reactive({ title: '', file: '', fileName: '', template: BLANK })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const picker = useTemplateRef<HTMLInputElement>('picker')
const templates = ref<Template[]>([])
const canManage = ref(false)
const undo = useUndo()
const nameOf = (tpl: Template) => tpl.own ? tpl.name : t(tpl.name)
const startItems = computed(() => [
  { value: BLANK, label: t('forms.screens.templates.blank') },
  ...templates.value.map(tpl => ({ value: tpl.key, label: nameOf(tpl) })),
  { value: FILE, label: t('forms.screens.templates.file') },
])
const chosen = computed(() => templates.value.find(tpl => tpl.key === state.template))
const chosenHelp = computed(() => {
  if (state.template === FILE) return state.fileName ? t('forms.screens.templates.file-chosen', { name: state.fileName }) : t('forms.screens.list.from-file-help')
  const tpl = chosen.value
  if (!tpl) return t('forms.screens.templates.blank-help')
  const about = tpl.own ? tpl.description : t(tpl.description ?? '')
  return [about, t('forms.screens.templates.questions', { count: tpl.questions }), tpl.anonymous ? t('forms.screens.templates.anonymous') : '', tpl.mode === 'record' ? t('forms.screens.templates.record') : ''].filter(Boolean).join(' ')
})
async function loadTemplates() {
  try {
    const got = await $api<{ templates: Template[], canManage: boolean }>('/api/forms/templates')
    templates.value = got.templates
    canManage.value = got.canManage
  }
  catch { /* a blank form can still be started */ }
}
async function removeTemplate(tpl: Template) {
  refusal.value = null
  try {
    const { removed } = await $api<{ removed: Record<string, unknown> }>(`/api/forms/templates/${tpl.key}` as string, { method: 'DELETE', body: {} })
    state.template = BLANK
    await loadTemplates()
    undo.offer(t('forms.screens.templates.removed', { name: tpl.name }), async () => {
      await $api('/api/forms/templates', { method: 'POST', body: removed })
      await loadTemplates()
    })
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
watch(open, (now) => {
  if (!now) return
  Object.assign(state, { title: '', file: '', fileName: '', template: BLANK })
  refusal.value = null
  loadTemplates()
})
async function load(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  state.file = await file.text()
  state.fileName = file.name
  try {
    const parsed = JSON.parse(state.file) as { title?: unknown }
    if ((!state.title.trim() || state.title === offered) && typeof parsed.title === 'string') state.title = offered = parsed.title
  }
  catch { /* said when the form is created */ }
}
async function create() {
  refusal.value = null
  let definition: unknown
  if (state.template === FILE) {
    try {
      const parsed = JSON.parse(state.file) as Record<string, unknown>
      definition = parsed.file === 'proscenium.form' ? parsed.definition : parsed
    }
    catch {
      refusal.value = { status: 422, code: 'forms.definition.invalid', reason: t('forms.screens.json.not-json') } // not-policy: the status of an invalid request
      return
    }
  }
  try {
    const made = await $api<{ formId: string }>('/api/forms/forms', { method: 'POST', body: { title: state.title, ...(definition !== undefined ? { definition } : state.template !== BLANK ? { template: state.template } : {}) } })
    open.value = false
    await navigateTo(`/console/forms/${made.formId}`)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
// The template's name (or the file's title) is offered as the form's, until the person writes their own.
let offered = ''
watch(() => state.template, (now) => {
  // Choosing "A file" opens the file picker at once; choosing anything else lets go of the file.
  if (now === FILE && !state.file) picker.value?.click()
  if (now !== FILE) Object.assign(state, { file: '', fileName: '' })
  if (state.title.trim() && state.title !== offered) return
  offered = chosen.value ? nameOf(chosen.value) : ''
  state.title = offered
})
const validate = () => [...needs({ title: state.title }), ...(state.template === FILE && !state.file ? [{ name: 'template', message: t('forms.screens.templates.file-needed') }] : [])]
const formsNewForm = useFormRef('formsNewForm')
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('forms.screens.list.new')"
  >
    <template #body>
      <UForm
        id="forms-new"
        ref="formsNewForm"
        :state="state"
        :validate="validate"
        class="space-y-4"
        novalidate
        @submit="create"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="template"
          :label="t('forms.screens.templates.start-from')"
          :help="chosenHelp"
        >
          <div class="flex items-center gap-2">
            <USelect
              v-model="state.template"
              :items="startItems"
              class="min-w-64"
            />
            <IconButton
              v-if="chosen?.own && canManage"
              icon="i-lucide-trash-2"
              size="sm"
              :label="t('forms.screens.templates.remove', { name: chosen.name })"
              @click="removeTemplate(chosen)"
            />
            <IconButton
              v-if="state.template === FILE"
              icon="i-lucide-folder-open"
              size="sm"
              :label="t('forms.screens.templates.choose-file')"
              @click="picker?.click()"
            />
          </div>
        </UFormField>
        <UFormField
          name="title"
          :label="t('forms.screens.settings.name')"
          :help="t('forms.screens.list.name-help')"
          required
        >
          <UInput
            v-model="state.title"
            maxlength="120"
            autofocus
          />
        </UFormField>
        <input
          ref="picker"
          type="file"
          accept=".json,application/json"
          class="hidden"
          @change="load"
        >
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="forms-new"
        :loading="formsNewForm?.loading"
        :label="t('forms.screens.list.create')"
      />
    </template>
  </UModal>
</template>
