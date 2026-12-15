<!-- The later steps of a collection: the second counter's own count, which must match the first (SD3),
     then the day a fund's tin was banked (FR-39) or another charity's money handed over (SD8). -->
<script setup lang="ts">
interface Stepping { collection: { id: string, beneficiaryName: string | null, fundName: string | null, collectedOn: string }, step: 'check' | 'hand-over' | 'bank' }
const props = defineProps<{ stepping: Stepping | null, accounts: { id: string, label: string }[] }>()
const emit = defineEmits<{ close: [], saved: [] }>()
const { t, $api, toRefusal, fieldErrors, toast, formEl, today } = useFundraisingForm()
const form = reactive({ countedMinor: null as number | null, handedOverOn: '', bankedOn: '', providerAccountId: undefined as string | undefined, reference: '' })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const open = computed({ get: () => !!props.stepping, set: (v) => { if (!v) emit('close') } })
const step = computed(() => props.stepping?.step ?? 'check')
watch(() => props.stepping, (s) => {
  if (!s) return
  Object.assign(form, { countedMinor: null, handedOverOn: today(), bankedOn: today(), providerAccountId: props.accounts[0]?.id, reference: '' })
  refusal.value = null
})
const BODIES = {
  'check': () => ({ countedMinor: form.countedMinor }),
  'hand-over': () => ({ handedOverOn: form.handedOverOn }),
  'bank': () => ({ bankedOn: form.bankedOn, providerAccountId: form.providerAccountId, reference: form.reference.trim() }),
}
const validate = () => needs(BODIES[step.value]())

async function save() {
  if (!props.stepping) return
  refusal.value = null
  const body = BODIES[step.value]()
  try {
    await $api(`/api/fundraising/collections/${props.stepping.collection.id}/${step.value}` as string, { method: 'POST', body })
    toast.add({ title: t(`fundraising.collection.done.${step.value}`), color: 'success' })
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
    :title="t(`fundraising.collection.step.${step}`)"
    :description="t(`fundraising.collection.step-help.${step}`, { name: stepping?.collection.beneficiaryName ?? stepping?.collection.fundName ?? '' })"
  >
    <template #body>
      <UForm
        id="fundraising-collection-step"
        ref="formEl"
        :state="form"
        :validate="validate"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          v-if="step === 'check'"
          name="countedMinor"
          :label="t('fundraising.collection.your-count')"
          required
        >
          <FieldMoney
            v-model="form.countedMinor"
            :min="1"
          />
        </UFormField>
        <FundraisingBankFields
          v-else-if="step === 'bank'"
          v-model:on="form.bankedOn"
          v-model:account-id="form.providerAccountId"
          v-model:reference="form.reference"
          :accounts="accounts"
          date-name="bankedOn"
          :date-label="t('fundraising.collection.banked')"
        />
        <UFormField
          v-else
          name="handedOverOn"
          :label="t('fundraising.collection.handed-over')"
          required
        >
          <FieldDate
            v-model="form.handedOverOn"
            :min="stepping?.collection.collectedOn"
            :max="today()"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-collection-step"
        :loading="formEl?.loading"
        :label="t(`fundraising.collection.step.${step}`)"
      />
    </template>
  </UModal>
</template>
