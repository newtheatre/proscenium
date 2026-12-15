<!-- Reserving a till sale for somebody to pay later, at the desk or by phone (BO-34): the reservation is
     emailed to them, or to the holder of the passes in it when nobody else is named. -->
<script setup lang="ts">
import type { Buyer } from './BoxOfficeBuyerPicker.vue'

/** `sale`: what the panel told the till; `amountMinor`: the till's total for it, priced with `pricing`. */
const props = defineProps<{ sale: unknown, amountMinor: number, pricing?: { codes: string[], staff: { promotionId: string, reason?: string }[] }, holder: string | null }>()
const emit = defineEmits<{ done: [{ orderId: string, reference: string }] }>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useT()
const { $api } = useNuxtApp()
const { money } = await useMoney()
const { toRefusal } = useRefusal()
const buyer = ref<Buyer | undefined>()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const reserving = ref(false)

watch(open, (now) => {
  if (!now) return
  buyer.value = undefined
  refusal.value = null
})
async function reserve() {
  reserving.value = true
  refusal.value = null
  try {
    const to = buyer.value ? ('email' in buyer.value ? { email: buyer.value.email } : { accountId: buyer.value.accountId }) : {}
    const done = await $api<{ orderId: string, reference: string }>('/api/box-office/desk/reserve', { method: 'POST', body: { sale: props.sale, expectedTotalMinor: props.amountMinor, pricing: props.pricing, ...to } })
    open.value = false
    emit('done', done)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    reserving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('box-office.screens.panel.reserve.title')"
    :description="t('box-office.screens.panel.reserve.description', { amount: money(amountMinor) })"
  >
    <template #body>
      <UForm
        :state="{ buyer }"
        :validate="() => needs({ buyer: holder ? true : buyer })"
        novalidate
        class="space-y-4"
        @submit="reserve"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="buyer"
          :label="t('box-office.screens.panel.reserve.for')"
          :help="holder ? t('box-office.screens.panel.reserve.for-holder', { name: holder }) : t('box-office.screens.panel.reserve.for-help')"
          :required="!holder"
        >
          <BoxOfficeBuyerPicker
            v-model="buyer"
            :domains="[]"
            :placeholder="t('box-office.screens.panel.reserve.for-placeholder')"
          />
        </UFormField>
        <div class="flex justify-end gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            :label="t('box-office.screens.panel.reserve.cancel')"
            @click="open = false"
          />
          <UButton
            type="submit"
            :label="t('box-office.screens.panel.reserve.confirm')"
            :loading="reserving"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
