<!-- A note by department, or its correction by its author before submit; after submit, an addendum.
     About the show, never a person: anything about someone goes to front of house's incident log. -->
<script setup lang="ts">
import type { NoteRow, ShowReportView } from '../../shared/show-reports'

const props = defineProps<{ view: ShowReportView, note: NoteRow | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ send: [path: string, method: 'POST', body: object, message?: string] }>()
const { t } = useT()
const addendum = computed(() => props.view.report?.state === 'submitted')
const form = reactive({ departmentTermId: undefined as string | undefined, body: '', action: false })
watch(open, (v) => {
  if (v) Object.assign(form, { departmentTermId: props.note?.departmentTermId ?? undefined, body: props.note?.body ?? '', action: props.note?.action ?? false })
})
const departments = computed(() => props.view.departments.map(d => ({ value: d.id, label: d.name })))
const errors = () => needs({ body: form.body.trim() })

function save() {
  const body = { departmentTermId: form.departmentTermId ?? null, body: form.body.trim(), action: !addendum.value && form.action }
  emit('send', props.note ? `/notes/${props.note.id}/correct` : '/notes', 'POST', body, t(props.note ? 'productions.report.note-corrected' : addendum.value ? 'productions.report.addendum-added' : 'productions.report.note-added'))
  open.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="note ? t('productions.report.correct-note') : addendum ? t('productions.report.new-addendum') : t('productions.report.new-note')"
  >
    <template #body>
      <UForm
        id="productions-report-note"
        :state="form"
        :validate="errors"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <p class="text-sm text-muted">
          {{ t('productions.report.about-the-show') }}
        </p>
        <UFormField
          name="departmentTermId"
          :label="t('productions.report.department')"
        >
          <USelect
            v-model="form.departmentTermId"
            :items="departments"
            :placeholder="t('productions.report.general')"
          />
        </UFormField>
        <UFormField
          name="body"
          :label="t('productions.report.note')"
          required
        >
          <UTextarea
            v-model="form.body"
            :rows="3"
            maxlength="2000"
          />
        </UFormField>
        <UCheckbox
          v-if="!addendum"
          v-model="form.action"
          :label="t('productions.report.action-for-next')"
        />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="productions-report-note"
        :label="t('productions.report.save-note')"
      />
    </template>
  </UModal>
</template>
