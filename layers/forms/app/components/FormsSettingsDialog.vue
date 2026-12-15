<!-- A form's own settings: its title, how long its answers are kept, and whether it records who answers.
     What people read before and after the questions is on the canvas, at the form's two ends. -->
<script setup lang="ts">
import type { BuilderForm } from '../composables/useFormBuilder'

const props = defineProps<{ form: BuilderForm }>()
const emit = defineEmits<{ saved: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
// `recordsWho` is the form's anonymous flag the right way up: on, people are known by account or by the address its respondent item asks for.
const state = reactive({ slug: '', title: '', retentionDays: null as number | null, recordsWho: true, allowEdits: false })
// Custom fields are filled in on their record: they have no address, and nobody changes an answer sent.
const fields = computed(() => props.form.mode === 'record')
// Kept in whole days; asked for as a number and a unit, so two years is not typed as 730.
const DAY = 86_400 // not-policy: seconds in a day
const retention = computed<number | null | undefined>({
  get: () => state.retentionDays === null ? null : state.retentionDays * DAY,
  set: (seconds) => { state.retentionDays = seconds === null || seconds === undefined ? null : Math.max(1, Math.round(seconds / DAY)) },
})
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const formEl = useFormRef('formEl')
watch(open, (now) => {
  if (!now) return
  Object.assign(state, { slug: props.form.slug, title: props.form.title, retentionDays: props.form.retentionDays, recordsWho: !props.form.anonymous, allowEdits: props.form.allowEdits })
  refusal.value = null
})
async function save() {
  refusal.value = null
  try {
    await $api(`/api/forms/forms/${props.form.id}`, { method: 'PATCH', body: { title: state.title, ...(!fields.value && state.slug.trim() !== props.form.slug ? { slug: state.slug.trim() } : {}), retentionDays: state.retentionDays, ...(fields.value ? {} : { allowEdits: state.allowEdits && state.recordsWho }), ...(props.form.liveVersion === null && !fields.value ? { anonymous: !state.recordsWho } : {}) } })
    open.value = false
    emit('saved')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('forms.screens.settings.title')"
  >
    <template #body>
      <UForm
        id="forms-settings"
        ref="formEl"
        :state="state"
        :validate="() => needs({ title: state.title })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="title"
          :label="t('forms.screens.settings.name')"
          required
        >
          <UInput
            v-model="state.title"
            maxlength="120"
          />
        </UFormField>
        <UFormField
          v-if="!fields"
          name="slug"
          :label="t('forms.screens.settings.address')"
          :help="t(form.liveVersion === null ? 'forms.screens.settings.address-help' : 'forms.screens.settings.address-help-live')"
        >
          <UFieldGroup>
            <UBadge
              color="neutral"
              variant="outline"
              size="lg"
              label="/forms/"
            />
            <UInput
              v-model="state.slug"
              maxlength="60"
              autocapitalize="none"
              spellcheck="false"
            />
          </UFieldGroup>
        </UFormField>
        <UFormField
          name="retentionDays"
          :label="t('forms.screens.settings.retention')"
          :help="t('forms.screens.settings.retention-help')"
        >
          <DurationInput
            v-model="retention"
            min="1d"
            :units="['day', 'week', 'month', 'year']"
            :label="t('forms.screens.settings.retention')"
          />
        </UFormField>
        <UFormField
          v-if="!fields"
          name="anonymous"
          :help="t(form.liveVersion !== null ? 'forms.screens.settings.records-who-fixed' : state.recordsWho ? 'forms.screens.settings.records-who-help' : 'forms.screens.settings.records-who-off')"
        >
          <USwitch
            v-model="state.recordsWho"
            :disabled="form.liveVersion !== null"
            :label="t('forms.screens.settings.records-who')"
          />
        </UFormField>
        <UFormField
          v-if="!fields"
          name="allowEdits"
          :help="t(state.recordsWho ? 'forms.screens.settings.allow-edits-help' : 'forms.screens.settings.allow-edits-anonymous')"
        >
          <USwitch
            v-model="state.allowEdits"
            :disabled="!state.recordsWho"
            :label="t('forms.screens.settings.allow-edits')"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="forms-settings"
        :loading="formEl?.loading"
        :label="t('forms.screens.settings.save')"
      />
    </template>
  </UModal>
</template>
