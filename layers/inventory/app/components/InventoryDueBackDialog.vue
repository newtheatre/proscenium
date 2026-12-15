<!-- A new due-back date for a loan (L10): the department's "Change due date", or a borrower's
     "Ask for more time", which needs a date after the one it has. -->
<script setup lang="ts">
const props = defineProps<{ title: string, help: string, action: string, dueBackOn: string, later?: boolean, refusal?: Refusal | null, save: (dueBackOn: string) => Promise<unknown> }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useT()
const date = ref<string | null>(null)
const dueBackForm = useFormRef('dueBackForm')
watch(open, (now) => { if (now) date.value = null })

function validate() {
  if (!date.value) return [{ name: 'dueBackOn', message: t('inventory.loan.date-needed') }]
  if (props.later && date.value <= props.dueBackOn) return [{ name: 'dueBackOn', message: t('inventory.loan.date-later') }]
  return []
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
  >
    <template #body>
      <UForm
        id="inventory-due-back"
        ref="dueBackForm"
        class="space-y-4"
        :state="{ dueBackOn: date }"
        :validate="validate"
        novalidate
        @submit="save(date!)"
      >
        <RefusalNotice :refusal="refusal ?? null" />
        <UFormField
          name="dueBackOn"
          :label="t('inventory.kit.due-back-on')"
          :help="help"
        >
          <FieldDate
            v-model="date"
            :min="later ? dueBackOn : undefined"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="inventory-due-back"
        :loading="dueBackForm?.loading"
        :label="action"
      />
    </template>
  </UModal>
</template>
