<!-- Recording a collection as the first counter counted it (FR-39, FR-53): the fund it goes to (with
     any notes over the small donation limit) or the charity it was for, the day and the total. -->
<script setup lang="ts">
const props = defineProps<{ forFunds: boolean, forCharities: boolean, funds: { id: string, name: string }[], buildings: { id: string, name: string }[] }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const { t, $api, toRefusal, fieldErrors, toast, formEl, today } = useFundraisingForm()
const form = reactive({ for: 'fund' as 'fund' | 'charity', fundId: undefined as string | undefined, beneficiaryName: '', collectedOn: '', performanceId: null as string | null, spaceId: null as string | null, totalMinor: null as number | null, overLimitMinor: 0 as number | null })
const forItems = computed(() => (['fund', 'charity'] as const).map(value => ({ value, label: t(`fundraising.collection.for.${value}`) })))
const fundItems = computed(() => props.funds.map(f => ({ value: f.id, label: f.name })))
const buildingItems = computed(() => [{ value: null, label: t('fundraising.collection.no-building') }, ...props.buildings.map(b => ({ value: b.id, label: b.name }))])
const forFund = computed(() => form.for === 'fund')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
let idempotency = ''
watch(open, (now) => {
  if (!now) return
  Object.assign(form, { for: props.forFunds ? 'fund' : 'charity', fundId: props.funds[0]?.id, beneficiaryName: '', collectedOn: today(), performanceId: null, spaceId: null, totalMinor: null, overLimitMinor: 0 })
  refusal.value = null
  idempotency = crypto.randomUUID()
})

async function save() {
  refusal.value = null
  try {
    await $api('/api/fundraising/collections', {
      method: 'POST',
      headers: { 'idempotency-key': idempotency },
      body: {
        fundId: forFund.value ? form.fundId : null, beneficiaryName: forFund.value ? null : form.beneficiaryName.trim(), collectedOn: form.collectedOn,
        performanceId: form.performanceId, spaceId: forFund.value ? form.spaceId : null, totalMinor: form.totalMinor, overLimitMinor: forFund.value ? form.overLimitMinor ?? 0 : 0,
      },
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
        :validate="() => needs({ ...(forFund ? { fundId: form.fundId } : { beneficiaryName: form.beneficiaryName }), collectedOn: form.collectedOn, totalMinor: form.totalMinor })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          v-if="forFunds && forCharities"
          name="for"
        >
          <URadioGroup
            v-model="form.for"
            :items="forItems"
            orientation="horizontal"
          />
        </UFormField>
        <UFormField
          v-if="forFund"
          name="fundId"
          :label="t('fundraising.collection.fund')"
          required
        >
          <USelect
            v-model="form.fundId"
            :items="fundItems"
          />
        </UFormField>
        <UFormField
          v-else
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
          v-if="forFund && buildings.length"
          name="spaceId"
          :label="t('fundraising.collection.building')"
          :help="t('fundraising.collection.building-help')"
        >
          <USelect
            v-model="form.spaceId"
            :items="buildingItems"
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
        <UFormField
          v-if="forFund"
          name="overLimitMinor"
          :label="t('fundraising.collection.over-limit-label')"
          :help="t('fundraising.collection.over-limit-help')"
        >
          <FieldMoney
            v-model="form.overLimitMinor"
            :min="0"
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
