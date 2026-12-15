<!-- The forms attached to one record in a slot (forms.slot): a module that declares a slot places
     this on its record's page. It lists what is attached, with the address people answer at and
     where the responses are, and lets somebody who may attach a published form or take one away, or
     start a new one, from a template that suits the slot when a module ships one. A new form, a draft
     and a set of fields open in the builder's layer over the host's page, which is just as it was
     when the layer closes; the list is read again then, and focus returns to the form's row. A
     published form's responses open in a layer of their own, this place's first.
     The props are part of forms' interface to other modules. -->
<script setup lang="ts">
interface Attached { canRead: boolean, published: boolean, anonymous: boolean, id: string, formId: string, title: string, address: string, responseCount: number, status: 'active' | 'paused', opensAt: number | null, closesAt: number | null, formStatus: string }
interface There { slot: { id: string, label: string, limit: number, mode: 'submission' | 'record' }, attached: Attached[], forms: { id: string, title: string, anonymous: boolean }[] }

const props = defineProps<{
  /** The slot's id, such as `awards.nomination`. */
  slotId: string
  /** The id of the record the forms are attached to. For a slot of custom fields, `*`: every record of the type. */
  subject: string
}>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const at = computed(() => `/api/forms/slots/${encodeURIComponent(props.slotId)}/${encodeURIComponent(props.subject)}`)
const { data, refresh, error } = await useAPI<There>(() => at.value, { key: `forms:slot:${props.slotId}:${props.subject}` })

const adding = ref<string>()
const editing = ref<{ formId: string, anonymous: boolean }>()
const open = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const choices = computed(() => (data.value?.forms ?? []).map(f => ({ value: f.id, label: f.title })))
const room = computed(() => !!data.value && data.value.attached.length < data.value.slot.limit)

function terms(formId: string, anonymous = false) {
  editing.value = { formId, anonymous }
  open.value = true
}
const fields = computed(() => data.value?.slot.mode === 'record')
// Custom fields have no terms: nobody is sent them, they are filled in on each record.
const ALWAYS = { audience: 'signed_in', opensAt: null, closesAt: null, responseCap: null, onePerPerson: false, status: 'active' }
async function attachFields(formId: string) {
  refusal.value = null
  try {
    await $api(`${at.value}/${formId}` as string, { method: 'PUT', body: ALWAYS })
    toast.add({ title: t('forms.screens.fields.attached'), color: 'success' })
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  await saved()
}
// A new form or set of fields opens in the builder, from a template that suits the slot when there is one.
const starting = ref(false)
const root = useTemplateRef<HTMLElement>('root')
const building = ref<{ formId: string, title: string }>()
const layerOpen = ref(false)
let reread: Promise<void> | null = null
function build(formId: string, title: string) {
  building.value = { formId, title }
  layerOpen.value = true
}
watch(layerOpen, (now) => {
  if (!now) reread = saved()
})
/** Once the layer has gone, focus goes to what can be done to the form now, or failing that to the panel's first control. */
async function back() {
  await reread
  await nextTick()
  const id = building.value?.formId
  const target = root.value?.querySelector<HTMLElement>(`[data-form-actions="${id}"] :is(a, button)`) ?? root.value?.querySelector<HTMLElement>('a, button, input')
  target?.focus()
}
// Choosing a form opens its terms; it is attached when they are saved.
watch(adding, (id) => {
  const form = data.value?.forms.find(f => f.id === id)
  if (form && fields.value) attachFields(form.id)
  else if (form) terms(form.id, form.anonymous)
})
watch(open, (now) => {
  if (!now) adding.value = undefined
})
async function saved() {
  adding.value = undefined
  await refresh()
  await refreshFields()
}
/** Custom fields drawn on this page come from the same slot: what is attached has changed, so they are read again. */
async function refreshFields() {
  if (!fields.value) return
  const keys = Object.keys(useNuxtApp().payload.data).filter(k => k.startsWith(`forms:record:${props.slotId}:`))
  if (keys.length) await refreshNuxtData(keys)
}
// Somebody who may fill in fields but not attach them is shown nothing here, rather than a refusal.
const shut = computed(() => !!error.value && toRefusal(error.value).status === 403) // not-policy: HTTP status
async function detach(form: Attached) {
  refusal.value = null
  try {
    await $api(`${at.value}/${form.formId}` as string, { method: 'DELETE', body: {} })
    toast.add({ title: t(fields.value ? 'forms.screens.fields.detached' : 'forms.screens.slot.detached'), color: 'success' })
    await refresh()
    await refreshFields()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
// A published form's responses, read in a layer over this page; closing it puts focus back on what opened it.
const reading = ref<{ formId: string, title: string, place: string }>()
const readingOpen = ref(false)
function read(form: Attached) {
  reading.value = { formId: form.formId, title: form.title, place: form.id }
  readingOpen.value = true
}
function readBack() {
  root.value?.querySelector<HTMLElement>(`[data-form-responses="${reading.value?.formId}"]`)?.focus()
}
const state = (form: Attached) => !form.published ? 'draft' : form.formStatus !== 'live' ? 'paused' : formsTermsState(form, Date.now())
</script>

<template>
  <div
    v-if="!shut"
    ref="root"
    class="space-y-3"
  >
    <RefusalNotice :refusal="refusal ?? (error ? toRefusal(error) : null)" />
    <template v-if="data">
      <p
        v-if="!data.attached.length"
        class="text-sm text-muted"
      >
        {{ t(fields ? 'forms.screens.fields.none-attached' : 'forms.screens.slot.none') }}
      </p>
      <RecordList
        v-else
        :label="t(fields ? 'forms.screens.fields.attached-here' : 'forms.screens.slot.attached-here')"
      >
        <RecordListItem
          v-for="form in data.attached"
          :key="form.id"
          icon="i-lucide-file-text"
          :name="form.title"
          :description="fields || !form.published ? undefined : form.address"
        >
          <StatusBadge
            v-if="!fields || !form.published"
            :tone="state(form) === 'open' ? 'success' : state(form) === 'not-yet' ? 'info' : 'neutral'"
            :label="t(`forms.screens.slot.state.${state(form)}`)"
          />
          <UButton
            v-if="!fields && form.published && form.canRead"
            variant="link"
            size="sm"
            icon="i-lucide-table-2"
            :data-form-responses="form.formId"
            :label="t('forms.screens.link.responses', { count: form.responseCount })"
            :aria-label="t('forms.screens.slot.responses-n', { count: form.responseCount, name: form.title })"
            @click="read(form)"
          />
          <span
            v-else-if="!fields && form.published"
            class="text-sm text-muted"
          >{{ t('forms.screens.link.responses', { count: form.responseCount }) }}</span>
          <div
            class="flex gap-2"
            :data-form-actions="form.formId"
          >
            <UButton
              v-if="!form.published"
              size="sm"
              :label="t('forms.screens.slot.continue')"
              :aria-label="t('forms.screens.slot.continue-n', { name: form.title })"
              @click="build(form.formId, form.title)"
            />
            <UButton
              v-else-if="fields"
              color="neutral"
              variant="outline"
              size="sm"
              :label="t('forms.screens.fields.edit')"
              :aria-label="t('forms.screens.fields.edit-n', { name: form.title })"
              @click="build(form.formId, form.title)"
            />
            <template v-else>
              <UButton
                color="neutral"
                variant="outline"
                size="sm"
                :label="t('forms.screens.slot.edit')"
                :aria-label="t('forms.screens.slot.edit-n', { name: form.title })"
                @click="build(form.formId, form.title)"
              />
              <UButton
                color="neutral"
                variant="outline"
                size="sm"
                :label="t('forms.screens.slot.change')"
                :aria-label="t('forms.screens.slot.change-n', { name: form.title })"
                @click="terms(form.formId, form.anonymous)"
              />
            </template>
            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              :label="t('forms.screens.slot.detach')"
              :aria-label="t('forms.screens.slot.detach-n', { name: form.title })"
              @click="detach(form)"
            />
          </div>
        </RecordListItem>
      </RecordList>
      <UFormField
        v-if="room && (!fields || choices.length)"
        :label="t(fields ? 'forms.screens.fields.add' : 'forms.screens.slot.add')"
      >
        <template
          v-if="!choices.length"
          #help
        >
          {{ t('forms.screens.slot.nothing-published') }}
          <ULink
            to="/console/forms"
            class="underline"
          >
            {{ t('forms.screens.slot.go-to-forms') }}
          </ULink>
        </template>
        <USelectMenu
          v-model="adding"
          value-key="value"
          :items="choices"
          :disabled="!choices.length"
          :placeholder="t(fields ? 'forms.screens.fields.choose' : 'forms.screens.slot.choose')"
          class="min-w-64"
        />
      </UFormField>
      <div
        v-if="room"
        class="space-y-1"
      >
        <UButton
          :label="t(fields ? 'forms.screens.fields.new' : 'forms.screens.slot.new')"
          icon="i-lucide-plus"
          color="neutral"
          variant="subtle"
          @click="starting = true"
        />
        <p class="text-sm text-muted">
          {{ t(fields ? 'forms.screens.fields.new-help' : 'forms.screens.slot.new-help') }}
        </p>
      </div>
    </template>
    <FormsSlotNew
      v-if="data"
      v-model:open="starting"
      :slot-id="slotId"
      :subject="subject"
      :slot-label="data.slot.label"
      :mode="data.slot.mode"
      @created="build"
    />
    <!-- Loaded when first opened, so a host page does not carry the builder (metrics: what one page adds). -->
    <LazyFormsBuilderLayer
      v-if="building"
      v-model:open="layerOpen"
      :form-id="building.formId"
      :title="building.title"
      @changed="refresh()"
      @closed="back"
    />
    <LazyFormsResponsesLayer
      v-if="reading"
      v-model:open="readingOpen"
      :form-id="reading.formId"
      :title="reading.title"
      :place="reading.place"
      @closed="readBack"
    />
    <FormsLinkDialog
      v-if="editing"
      v-model:open="open"
      :form-id="editing.formId"
      :anonymous="editing.anonymous"
      :place="{ slot: slotId, subject }"
      @saved="saved"
    />
  </div>
</template>
