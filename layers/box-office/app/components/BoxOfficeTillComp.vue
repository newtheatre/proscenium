<!-- A ticket at the till swapped to Complimentary: it asks why, as every comp does, then makes that
     ticket free on the same seat. -->
<script setup lang="ts">
import type { TillOrderLine } from '../composables/useTillFound'

const props = defineProps<{ line: TillOrderLine | null, orderId: string }>()
const emit = defineEmits<{ close: [], done: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const reason = ref<string | undefined>()
const reasons = ref<{ value: string, label: string }[]>([])
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const saving = ref(false)

watch(() => props.line, async (line) => {
  if (!line) return
  reason.value = undefined
  refusal.value = null
  if (reasons.value.length) return
  try { reasons.value = (await $api<{ terms: { id: string, label: string }[] }>('/api/core/vocabularies/box-office.comp-reason/terms')).terms.map(r => ({ value: r.id, label: r.label })) }
  catch (e) { refusal.value = toRefusal(e) }
})
async function comp() {
  if (!props.line || !reason.value) return
  saving.value = true
  refusal.value = null
  try {
    await $api(`/api/box-office/orders/${props.orderId}/comp-lines` as string, { method: 'POST', body: { lineIds: [props.line.id], reasonTermId: reason.value } })
    emit('done')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    :open="!!line"
    :title="t('box-office.screens.panel.comp.title')"
    :description="t('box-office.screens.panel.comp.description')"
    @update:open="(open: boolean) => { if (!open) emit('close') }"
  >
    <template #body>
      <UForm
        :state="{ compReason: reason }"
        :validate="() => needs({ compReason: reason })"
        novalidate
        class="space-y-4"
        @submit="comp"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          :label="t('box-office.screens.panel.comp.reason')"
          name="compReason"
          required
        >
          <USelect
            v-model="reason"
            :items="reasons"
            :placeholder="t('box-office.screens.panel.comp.reason-placeholder')"
          />
        </UFormField>
        <div class="flex justify-end gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            :label="t('box-office.screens.panel.comp.cancel')"
            @click="emit('close')"
          />
          <UButton
            type="submit"
            :label="t('box-office.screens.panel.comp.confirm')"
            :loading="saving"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
