<!-- Putting a handed-over collection for another charity right (SD8): its charity, amount and days,
     with the reason, for a fundraising manager only. -->
<script setup lang="ts">
interface Handed { id: string, beneficiaryName: string | null, collectedOn: string, handedOverOn: string | null, totalMinor: number }
const props = defineProps<{ collection: Handed | null }>()
const emit = defineEmits<{ close: [], saved: [] }>()
const { t, $api, toRefusal, fieldErrors, toast, formEl, today } = useFundraisingForm()
const REASONS = ['miscounted', 'wrong-charity', 'wrong-date'] as const
const form = reactive({ beneficiaryName: '', collectedOn: '', handedOverOn: '', totalMinor: null as number | null, reason: undefined as typeof REASONS[number] | undefined })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const open = computed({ get: () => !!props.collection, set: (v) => { if (!v) emit('close') } })
const reasons = computed(() => REASONS.map(r => ({ value: r, label: t(`fundraising.collection.correct.reasons.${r}`) })))
watch(() => props.collection, (c) => {
  if (!c) return
  Object.assign(form, { beneficiaryName: c.beneficiaryName ?? '', collectedOn: c.collectedOn, handedOverOn: c.handedOverOn ?? '', totalMinor: c.totalMinor, reason: undefined })
  refusal.value = null
})
const validate = () => needs({ beneficiaryName: form.beneficiaryName, collectedOn: form.collectedOn, handedOverOn: form.handedOverOn, totalMinor: form.totalMinor, reason: form.reason })

async function save() {
  if (!props.collection) return
  refusal.value = null
  try {
    await $api(`/api/fundraising/collections/${props.collection.id}/correct` as string, { method: 'POST', body: { ...form, beneficiaryName: form.beneficiaryName.trim() } })
    toast.add({ title: t('fundraising.collection.correct.done'), color: 'success' })
    emit('saved')
    emit('close')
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
    :title="t('fundraising.collection.correct.title')"
    :description="t('fundraising.collection.correct.help')"
  >
    <template #body>
      <UForm
        id="fundraising-collection-correct"
        ref="formEl"
        :state="form"
        :validate="validate"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="beneficiaryName"
          :label="t('fundraising.collection.correct.charity')"
          required
        >
          <UInput
            v-model="form.beneficiaryName"
            maxlength="120"
          />
        </UFormField>
        <UFormField
          name="totalMinor"
          :label="t('fundraising.collection.correct.total')"
          required
        >
          <FieldMoney
            v-model="form.totalMinor"
            :min="1"
          />
        </UFormField>
        <UFormField
          name="collectedOn"
          :label="t('fundraising.collection.collected')"
          required
        >
          <FieldDate
            v-model="form.collectedOn"
            :max="form.handedOverOn || today()"
          />
        </UFormField>
        <UFormField
          name="handedOverOn"
          :label="t('fundraising.collection.handed-over')"
          required
        >
          <FieldDate
            v-model="form.handedOverOn"
            :min="form.collectedOn"
            :max="today()"
          />
        </UFormField>
        <UFormField
          name="reason"
          :label="t('fundraising.collection.correct.reason')"
          required
        >
          <USelect
            v-model="form.reason"
            :items="reasons"
            :placeholder="t('fundraising.collection.correct.reason-placeholder')"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-collection-correct"
        :loading="formEl?.loading"
        :label="t('fundraising.collection.correct.save')"
      />
    </template>
  </UModal>
</template>
