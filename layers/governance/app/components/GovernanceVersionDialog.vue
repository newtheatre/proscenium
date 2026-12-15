<!-- Upload a version (D2): a PDF or an image of the document and a line on what changed. The file is
     checked first; until a signer approves it, the version in force stays as it was. -->
<script setup lang="ts">
import type { DocumentRow } from '../../server/register/documents'

const props = defineProps<{ document: DocumentRow | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const form = reactive({ file: null as File | null, changeNote: '' })
const failed = ref('')
const sending = ref(false)
const { t, act, refusal, busy, formEl, finish } = useGovernanceDialog(open, () => {
  Object.assign(form, { file: null, changeNote: '' })
  failed.value = ''
})
const { send } = useCheckedUpload()
const validate = () => needs({ file: form.file })

async function save() {
  if (!props.document || !form.file) return
  failed.value = ''
  sending.value = true
  let fileId: string
  try {
    fileId = await send('governance.document-version', props.document.id, form.file)
  }
  catch (e) {
    failed.value = e instanceof Error ? e.message : t('governance.version-form.refused')
    return
  }
  finally {
    sending.value = false
  }
  const done = await act<{ number: number }>(`/api/governance/documents/${encodeURIComponent(props.document.id)}/versions`, { method: 'POST', body: { fileId, changeNote: form.changeNote.trim() } }, formEl.value)
  if (!done) return
  finish(t('governance.version-form.saved', { number: done.number, title: props.document.title }))
  emit('saved')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('governance.version-form.title', { title: document?.title ?? '' })"
  >
    <template #body>
      <UForm
        id="governance-version-form"
        ref="formEl"
        class="space-y-4"
        :state="form"
        :validate="validate"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UAlert
          v-if="failed"
          color="error"
          variant="subtle"
          icon="i-lucide-octagon-alert"
          :title="failed"
        />
        <UFormField
          name="file"
          :label="t('governance.version-form.file')"
          :help="t('governance.version-form.file-help')"
          required
        >
          <UFileUpload
            v-model="form.file"
            accept="application/pdf,image/png,image/jpeg"
            :label="t('governance.version-form.drop')"
            class="w-full"
          />
        </UFormField>
        <UFormField
          name="changeNote"
          :label="t('governance.version-form.change-note')"
          :help="t('governance.version-form.change-note-help')"
        >
          <UTextarea
            v-model="form.changeNote"
            :rows="2"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <GovernanceDialogFooter
        form="governance-version-form"
        :busy="busy || sending"
        :label="t('governance.version-form.upload')"
        @cancel="open = false"
      />
    </template>
  </UModal>
</template>
