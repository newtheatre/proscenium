<!-- Declining a loan request with an optional note to the borrower (S4, S5): from the loan's page or
     a loans list row. `save` sends it and answers whether it went. -->
<script setup lang="ts">
const props = defineProps<{ refusal: Refusal | null, save: (note: string) => Promise<boolean> }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useT()
const note = ref('')
const declineForm = useFormRef('declineForm')
watch(open, (now) => { if (now) note.value = '' })
async function send() {
  if (await props.save(note.value)) open.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('inventory.loan.decline')"
  >
    <template #body>
      <UForm
        id="inventory-decline"
        ref="declineForm"
        class="space-y-4"
        :state="{ note }"
        novalidate
        @submit="send"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="note"
          :label="t('inventory.loan.decline-note')"
          :help="t('inventory.loan.decline-help')"
        >
          <UTextarea
            v-model="note"
            maxlength="500"
            :rows="3"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="inventory-decline"
        color="error"
        :loading="declineForm?.loading"
        :label="t('inventory.loan.decline')"
      />
    </template>
  </UModal>
</template>
