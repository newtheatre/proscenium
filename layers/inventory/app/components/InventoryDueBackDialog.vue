<!-- A new due-back date for a loan (L10): the department's "Change due date", or a borrower's
     "Ask for more time", which needs a date after the one it has. -->
<script setup lang="ts">
const props = defineProps<{ title: string, help: string, action: string, dueBackOn: string, later?: boolean }>()
const emit = defineEmits<{ pick: [dueBackOn: string] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useT()
const date = ref<string | null>(null)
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
        :state="{ dueBackOn: date }"
        :validate="validate"
        novalidate
        @submit="emit('pick', date!)"
      >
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
        :label="action"
      />
    </template>
  </UModal>
</template>
