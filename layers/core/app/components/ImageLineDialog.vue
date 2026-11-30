<!-- An image for a Markdown body: a picture uploaded to the record's slot and described for people who
     cannot see it, put to use through `endpoint`, then handed back as the line the body holds. -->
<script setup lang="ts">
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ fileSlot: string, owner: string, endpoint: string, help: string, altHelp: string }>()
const emit = defineEmits<{ added: [line: string, image: { fileId: string, alt: string }] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { upload } = useDescribedUpload()
const formEl = useFormRef('formEl')
const form = reactive<{ file: File | null, altText: string }>({ file: null, altText: '' })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const ALT_MAX = 300 // not-policy: core's alt text column limit

watch(open, (now) => {
  if (!now) return
  Object.assign(form, { file: null, altText: '' })
  refusal.value = null
})

const validate = () => [
  ...(form.file ? [] : [{ name: 'file', message: t('core.image-line.choose-first') }]),
  ...(form.altText.trim() ? [] : [{ name: 'altText', message: t('core.image-line.describe') }]),
]

async function add() {
  refusal.value = null
  try {
    const fileId = await upload(props.fileSlot, props.owner, form.file!, form.altText.trim())
    const { line } = await $api<{ line: string }>(props.endpoint, { method: 'POST', body: { fileId } })
    emit('added', line, { fileId, alt: form.altText.trim() })
    open.value = false
  }
  catch (e) {
    const r = toRefusal(e)
    refusal.value = e instanceof Error && !('data' in e) ? { ...r, reason: e.message } : r
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('core.image-line.title')"
    :description="help"
  >
    <template #body>
      <UForm
        id="image-line"
        ref="formEl"
        :state="form"
        :validate="validate"
        class="space-y-4"
        novalidate
        @submit="add"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="file"
          :label="t('core.image-line.file')"
          required
        >
          <UFileUpload
            v-model="form.file"
            accept="image/png,image/jpeg,image/webp"
            :label="t('core.image-line.choose')"
          />
        </UFormField>
        <UFormField
          name="altText"
          :label="t('core.image-line.alt')"
          :help="altHelp"
          required
        >
          <UTextarea
            v-model="form.altText"
            :maxlength="ALT_MAX"
            autoresize
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="image-line"
        :loading="formEl?.loading"
        :label="t('core.image-line.add')"
      />
    </template>
  </UModal>
</template>
