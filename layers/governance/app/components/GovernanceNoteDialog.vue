<!-- Write or rewrite a handover note (GV-13): a heading, such as "Suppliers", and the note in Markdown. -->
<script setup lang="ts">
import type { PackNote } from '../../server/handover/detail'

const props = defineProps<{ note: PackNote | null, busy: boolean }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ save: [note: Pick<PackNote, 'heading' | 'body'> & { id?: string }] }>()
const { t } = useT()
const phone = useScreenQuery('(max-width: 639px)')
const form = reactive({ heading: '', body: '' })
watch(open, (now) => {
  if (now) Object.assign(form, { heading: props.note?.heading ?? '', body: props.note?.body ?? '' })
})
const validate = () => needs({ heading: form.heading.trim(), body: form.body.trim() })
const submit = () => emit('save', { id: props.note?.id, heading: form.heading.trim(), body: form.body.trim() })
</script>

<template>
  <USlideover
    v-model:open="open"
    :side="phone ? 'bottom' : 'right'"
    :title="note ? t('governance.handover-record.edit-note') : t('governance.handover-record.add-note')"
    :description="t('governance.handover-record.note-description')"
  >
    <template #body>
      <UForm
        id="governance-note-form"
        class="space-y-4"
        :state="form"
        :validate="validate"
        novalidate
        @submit="submit"
      >
        <UFormField
          name="heading"
          :label="t('governance.handover-record.note-heading')"
          :help="t('governance.handover-record.note-heading-help')"
          required
        >
          <UInput
            v-model="form.heading"
            :maxlength="100"
          />
        </UFormField>
        <UFormField
          name="body"
          :label="t('governance.handover-record.note-body')"
          required
        >
          <template #help>
            <MarkdownText
              :text="t('governance.handover-record.note-body-help')"
              inline
            />
          </template>
          <UTextarea
            v-model="form.body"
            :rows="10"
            :maxlength="20000"
            autoresize
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <GovernanceDialogFooter
        form="governance-note-form"
        :busy="busy"
        :label="t('governance.handover-record.save-note')"
        @cancel="open = false"
      />
    </template>
  </USlideover>
</template>
