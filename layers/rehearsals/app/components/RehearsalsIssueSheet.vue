<!-- Issuing a call sheet (screen P5, rules S1 to S3): the days it covers, the week shown to start
     with, a covering note and a preview. Issuing publishes the drafts in those days and tells each person their own calls. -->
<script setup lang="ts">
const props = defineProps<{ productionId: string, from: string, to: string, drafts: number }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ issued: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const busy = ref(false)
const form = reactive({ covers: { start: '', end: '' }, message: '' })
const { preview } = useSheetPreview({ productionId: () => props.productionId, open: () => open.value, form })
const drafts = computed(() => preview.value?.drafts ?? props.drafts)

watch(open, (now) => {
  if (!now) return
  refusal.value = null
  Object.assign(form, { covers: { start: props.from, end: props.to }, message: '' })
}, { immediate: true })

const required = () => needs({ covers: form.covers.start && form.covers.end ? 'set' : '' })

async function issue() {
  refusal.value = null
  busy.value = true
  try {
    const sheet = await $api<{ number: number, published: number, told: number }>(`/api/rehearsals/productions/${encodeURIComponent(props.productionId)}/sheets`, {
      method: 'POST',
      body: { coversFrom: form.covers.start, coversTo: form.covers.end, message: form.message.trim() || null },
    })
    toast.add({ title: t('rehearsals.sheet.issued', { number: String(sheet.number) }), description: t('rehearsals.sheet.issued-help', { published: sheet.published, told: sheet.told }), color: 'success' })
    emit('issued')
    open.value = false
  }
  catch (e) { refusal.value = toRefusal(e) }
  finally { busy.value = false }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('rehearsals.sheet.title')"
    :description="t('rehearsals.sheet.help')"
  >
    <template #body>
      <UForm
        id="rehearsals-sheet"
        :state="form"
        :validate="required"
        class="space-y-4"
        novalidate
        @submit="issue"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="covers"
          :label="t('rehearsals.sheet.covers')"
          required
        >
          <FieldDateRange v-model="form.covers" />
        </UFormField>
        <UFormField
          name="message"
          :label="t('rehearsals.sheet.message')"
          :hint="t('core.form.optional')"
          :help="t('rehearsals.sheet.message-help')"
        >
          <UTextarea
            v-model="form.message"
            :rows="4"
            maxlength="1000"
          />
        </UFormField>
        <RehearsalsSheetPreview
          v-if="preview"
          :preview="preview"
        />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="rehearsals-sheet"
        icon="i-lucide-send"
        :loading="busy"
        :label="drafts ? t('rehearsals.sheet.issue', { count: drafts }) : t('rehearsals.sheet.issue-none')"
      />
    </template>
  </UModal>
</template>
