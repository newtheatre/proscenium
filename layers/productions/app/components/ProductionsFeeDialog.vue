<!-- A fee typed by hand (PD-24): a deposit, an advance, a materials hire or anything else owed. -->
<script setup lang="ts">
import { FEE_KINDS } from '../../shared/rights'
import type { LicenceRow } from '../../shared/rights'

const props = defineProps<{ productionId: string, licence: LicenceRow }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const toast = useToast()
type Kind = Exclude<typeof FEE_KINDS[number], 'royalty'>
const form = reactive({ kind: 'deposit' as Kind, amountMinor: null as number | null, dueOn: '' })
const { formEl, refusal, submit } = useDialogForm(open, () => Object.assign(form, { kind: 'deposit', amountMinor: null, dueOn: '' }))
const kinds = computed(() => FEE_KINDS.filter((k): k is Kind => k !== 'royalty').map(value => ({ value, label: t(`productions.fees.kinds.${value}`) })))

const save = () => submit(async (key) => {
  await $api(`/api/productions/${encodeURIComponent(props.productionId)}/licences/${props.licence.id}/fees` as string, { method: 'POST', headers: { 'idempotency-key': key }, body: { ...form } })
  toast.add({ title: t('productions.fees.added'), color: 'success' })
  emit('saved')
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('productions.fees.new-title', { title: licence.workTitle })"
  >
    <template #body>
      <UForm
        id="productions-fee"
        ref="formEl"
        :state="form"
        :validate="() => needs({ amountMinor: form.amountMinor, dueOn: form.dueOn })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="kind"
          :label="t('productions.fees.kind')"
        >
          <USelect
            v-model="form.kind"
            :items="kinds"
          />
        </UFormField>
        <UFormField
          name="amountMinor"
          :label="t('productions.fees.amount')"
          required
        >
          <FieldMoney
            v-model="form.amountMinor"
            :currency="licence.currency"
          />
        </UFormField>
        <UFormField
          name="dueOn"
          :label="t('productions.fees.due')"
          required
        >
          <FieldDate v-model="form.dueOn" />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="productions-fee"
        :label="t('productions.fees.add')"
        :loading="formEl?.loading"
      />
    </template>
  </UModal>
</template>
