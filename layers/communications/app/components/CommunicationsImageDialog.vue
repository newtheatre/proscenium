<!-- S2's image block: a picture uploaded to the draft and described for people who cannot see it,
     then handed back as the line the body holds. -->
<script setup lang="ts">
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ campaignId: string }>()
const emit = defineEmits<{ added: [line: string] }>()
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
  ...(form.file ? [] : [{ name: 'file', message: t('communications.image.choose-first') }]),
  ...(form.altText.trim() ? [] : [{ name: 'altText', message: t('communications.image.describe') }]),
]

async function add() {
  refusal.value = null
  try {
    const fileId = await upload('communications.campaign-image', props.campaignId, form.file!, form.altText.trim())
    const { line } = await $api<{ line: string }>(`/api/communications/campaigns/${props.campaignId}/images`, { method: 'POST', body: { fileId } })
    emit('added', line)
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
    :title="t('communications.image.title')"
    :description="t('communications.image.help')"
  >
    <template #body>
      <UForm
        id="communications-image"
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
          :label="t('communications.image.file')"
          required
        >
          <UFileUpload
            v-model="form.file"
            accept="image/png,image/jpeg,image/webp"
            :label="t('communications.image.choose')"
          />
        </UFormField>
        <UFormField
          name="altText"
          :label="t('communications.image.alt')"
          :help="t('communications.image.alt-help')"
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
        form="communications-image"
        :loading="formEl?.loading"
        :label="t('communications.image.add')"
      />
    </template>
  </UModal>
</template>
