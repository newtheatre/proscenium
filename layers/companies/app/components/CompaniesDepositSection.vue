<!-- An engagement's deposit on the Settlement tab (CO-35, rules M2, M3, E5): what is due or held, and
     the next step. It goes back once the settlement is approved, less what that keeps; a cancelled
     engagement's goes back or is kept whole. Payments' refund rules decide who approves a return. -->
<script setup lang="ts">
const props = defineProps<{ engagementId: string }>()
const { t } = useT()
const { money } = useMoneyText()
const { confirm } = useConfirm()
const { offer } = useUndo()
const { data, refresh, refusal, close: send } = await useDeposit(() => props.engagementId)
const taking = ref(false)
const TONES = { 'none': 'neutral', 'due': 'warning', 'held': 'info', 'returned': 'neutral', 'kept': 'neutral', 'part-kept': 'neutral' } as const
const amount = (minor: number) => money(minor, data.value!.currency)
const description = computed(() => {
  const d = data.value
  if (!d) return undefined
  if (d.returning) return t('companies.deposit.returning', { amount: amount(d.returning.amountMinor) })
  if (d.state === 'held' && d.keptMinor) return t('companies.deposit.kept-by-settlement', { kept: amount(d.keptMinor), back: amount(d.returnMinor) })
  return t(`companies.deposit.says.${d.state}`, { amount: amount(d.amountMinor) })
})

function taken() {
  void refresh()
  offer(t('companies.deposit.taken'))
}
async function close(action: 'return' | 'keep') {
  const back = action === 'return'
  const verb = t(back ? 'companies.deposit.return' : 'companies.deposit.keep')
  if (!await confirm({ verb, thing: amount((back ? data.value?.returnMinor : data.value?.amountMinor) ?? 0), consequence: t(back ? 'companies.deposit.return-consequence' : 'companies.deposit.keep-consequence'), button: verb })) return
  await send(action)
}
</script>

<template>
  <PageSection
    v-if="data && data.state !== 'none'"
    :title="t('companies.deposit.title')"
    :description="description"
  >
    <template #actions>
      <StatusBadge
        :label="t(`companies.deposit.states.${data.state}`)"
        :tone="TONES[data.state]"
      />
    </template>
    <RefusalNotice :refusal="refusal" />
    <div class="flex flex-wrap gap-2">
      <UButton
        v-if="data.canTake"
        :label="t('companies.deposit.take')"
        icon="i-lucide-banknote"
        color="neutral"
        variant="outline"
        @click="taking = true"
      />
      <UButton
        v-if="data.canReturn"
        :label="t('companies.deposit.return-amount', { amount: amount(data.returnMinor) })"
        icon="i-lucide-undo-2"
        color="neutral"
        variant="outline"
        loading-auto
        @click="close('return')"
      />
      <UButton
        v-if="data.canKeep"
        :label="t('companies.deposit.keep')"
        icon="i-lucide-lock"
        color="neutral"
        variant="outline"
        loading-auto
        @click="close('keep')"
      />
    </div>
    <CompaniesDepositDialog
      v-model:open="taking"
      :engagement-id="engagementId"
      :deposit="data"
      @taken="taken"
    />
  </PageSection>
</template>
