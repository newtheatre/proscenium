<!-- Proposing a disposal (INV-38, D1, D5): how it goes, how many of a counted item, and to which
     organisation; a stolen item takes the police reference. Someone else approves it. -->
<script setup lang="ts">
import { TAKES_RECIPIENT, type DisposalDraft } from '../composables/useDisposals'
import type { ItemDetail } from '../../shared/items'

const props = defineProps<{ item: ItemDetail, methods: { value: string, label: string }[], busy?: boolean, refusal?: Refusal | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ save: [draft: DisposalDraft] }>()
const { t } = useT()
const blank = (): DisposalDraft => ({ quantity: props.item.quantity, method: 'scrapped', recipient: '', policeReference: '' })
const state = reactive(blank())
watch(open, (now) => {
  if (now) Object.assign(state, blank())
})
const counted = computed(() => props.item.tracking === 'counted')
const validate = () => counted.value && (state.quantity < 1 || state.quantity > props.item.quantity)
  ? [{ name: 'quantity', message: t('inventory.disposal.quantity-range', { count: props.item.quantity }) }]
  : []
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('inventory.disposal.propose-title', { tag: item.tag })"
    :description="t('inventory.disposal.propose-help')"
  >
    <template #body>
      <UForm
        id="inventory-dispose"
        class="space-y-4"
        :state="state"
        :validate="validate"
        novalidate
        @submit="emit('save', { ...state })"
      >
        <RefusalNotice :refusal="refusal ?? null" />
        <UFormField
          name="method"
          :label="t('inventory.disposal.method')"
        >
          <USelect
            v-model="state.method"
            :items="methods"
          />
        </UFormField>
        <UFormField
          v-if="counted"
          name="quantity"
          :label="t('inventory.disposal.quantity')"
        >
          <FieldNumber
            v-model="state.quantity"
            :min="1"
            :max="item.quantity"
          />
        </UFormField>
        <UFormField
          v-if="TAKES_RECIPIENT.includes(state.method)"
          name="recipient"
          :label="t('inventory.disposal.recipient')"
          :help="t('inventory.disposal.recipient-help')"
        >
          <UInput
            v-model="state.recipient"
            maxlength="120"
          />
        </UFormField>
        <UFormField
          v-if="state.method === 'stolen'"
          name="policeReference"
          :label="t('inventory.disposal.police-reference')"
        >
          <UInput
            v-model="state.policeReference"
            maxlength="40"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="inventory-dispose"
        :loading="busy"
        :label="t('inventory.disposal.propose')"
      />
    </template>
  </UModal>
</template>
