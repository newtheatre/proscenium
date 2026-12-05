<!-- Revoke an award with a reason: it leaves the roll and stops its ticket price. -->
<script setup lang="ts">
const props = defineProps<{ award: { id: string, recipientName: string, typeName: string } }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()

const reason = ref('')
const revokeEl = useFormRef('revokeEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
watch(open, (now) => {
  if (!now) return
  reason.value = ''
  refusal.value = null
})
async function revoke() {
  refusal.value = null
  try {
    await $api(`/api/awards/awards/${props.award.id}/revoke` as string, { method: 'POST', body: { reason: reason.value.trim() } })
    open.value = false
    toast.add({ title: t('awards.screens.award.revoked-toast'), color: 'success' })
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    revokeEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('awards.screens.award.revoke-title', { name: award.recipientName, award: award.typeName })"
    :description="t('awards.screens.award.revoke-help')"
  >
    <template #body>
      <UForm
        id="awards-revoke"
        ref="revokeEl"
        :state="{ reason }"
        :validate="() => needs({ reason })"
        class="space-y-4"
        novalidate
        @submit="revoke"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="reason"
          :label="t('awards.screens.award.revoke-reason')"
          required
        >
          <UTextarea
            v-model="reason"
            :rows="3"
            maxlength="500"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="awards-revoke"
        color="error"
        :loading="revokeEl?.loading"
        :label="t('awards.screens.award.revoke')"
      />
    </template>
  </UModal>
</template>
