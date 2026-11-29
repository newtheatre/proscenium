<!-- Recording a collection for another charity as the first counter counted it (FR-53): the charity,
     the day and the total. A second person checks it. -->
<script setup lang="ts">
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const { t, $api, toRefusal, fieldErrors, toast, formEl, today } = useFundraisingForm()
const form = reactive({ beneficiaryName: '', collectedOn: '', performanceId: null as string | null, totalMinor: null as number | null })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
let idempotency = ''
watch(open, (now) => {
  if (!now) return
  Object.assign(form, { beneficiaryName: '', collectedOn: today(), performanceId: null, totalMinor: null })
  refusal.value = null
  idempotency = crypto.randomUUID()
})

async function save() {
  refusal.value = null
  try {
    await $api('/api/fundraising/collections', {
      method: 'POST',
      headers: { 'idempotency-key': idempotency },
      body: { beneficiaryName: form.beneficiaryName.trim(), collectedOn: form.collectedOn, performanceId: form.performanceId, totalMinor: form.totalMinor },
    })
    toast.add({ title: t('fundraising.collection.recorded'), description: t('fundraising.collection.recorded-help'), color: 'success' })
    open.value = false
    emit('saved')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('fundraising.collection.new')"
    :description="t('fundraising.collection.new-help')"
  >
    <template #body>
      <UForm
        id="fundraising-collection"
        ref="formEl"
        :state="form"
        :validate="() => needs({ beneficiaryName: form.beneficiaryName, collectedOn: form.collectedOn, totalMinor: form.totalMinor })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="beneficiaryName"
          :label="t('fundraising.collection.charity')"
          required
        >
          <UInput
            v-model="form.beneficiaryName"
            maxlength="120"
          />
        </UFormField>
        <UFormField
          name="collectedOn"
          :label="t('fundraising.collection.collected')"
          required
        >
          <FieldDate
            v-model="form.collectedOn"
            :max="today()"
          />
        </UFormField>
        <UFormField
          name="totalMinor"
          :label="t('fundraising.collection.total')"
          required
        >
          <FieldMoney
            v-model="form.totalMinor"
            :min="1"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-collection"
        :loading="formEl?.loading"
        :label="t('fundraising.collection.save')"
      />
    </template>
  </UModal>
</template>
