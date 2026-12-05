<!-- Renewing one of the person's own memberships from My membership: the scheme's own lengths and,
     where it checks a reference again, the reference. These come with the membership, so a closed
     scheme still renews. A fee goes on to the Pay page. -->
<script setup lang="ts">
import type { MembershipFee, MembershipRenewAsks } from '../utils/membership-join'

const props = defineProps<{ renewing: { id: string, schemeName: string, asks: MembershipRenewAsks | null } | null }>()
const emit = defineEmits<{ close: [], renewed: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { money: moneyText } = useMoneyText()
const toast = useToast()
const money = (fee: MembershipFee) => moneyText(fee.amountMinor, fee.currency)

const choice = reactive({ lengthOptionId: undefined as string | undefined, reference: '' })
const asks = computed(() => props.renewing?.asks ?? null)
const choosing = computed(() => !asks.value?.endsByList && (asks.value?.options.length ?? 0) > 1)
const optionLabel = (o: { name: string, fee: MembershipFee | null }) => o.fee ? `${o.name}, ${money(o.fee)}` : o.name
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const fieldRefusal = (field: string) => refusal.value?.fields?.[field] ? refusal.value : null
// Said under its field instead, so it is not said twice.
const notice = computed(() => refusal.value && !(asks.value?.asksFor && fieldRefusal('reference')) && !(choosing.value && fieldRefusal('lengthOptionId')) ? refusal.value : null)
watch(() => props.renewing?.id, () => {
  Object.assign(choice, { lengthOptionId: undefined, reference: '' })
  refusal.value = null
})

async function renew() {
  refusal.value = null
  const renewing = props.renewing!
  try {
    const done = await $api<{ pending: boolean, membershipId: string, waiting?: string }>(`/api/membership/mine/${renewing.id}/renew` as string, {
      method: 'POST',
      headers: { 'idempotency-key': crypto.randomUUID() },
      body: { lengthOptionId: asks.value?.endsByList ? null : choice.lengthOptionId ?? (asks.value?.options.length === 1 ? asks.value.options[0]!.id : null), reference: choice.reference.trim() || undefined },
    })
    if (done.waiting === 'payment') return navigateTo(`/account/membership/${done.membershipId}/pay`)
    toast.add({ title: t(done.pending ? 'membership.screens.mine.renew-pending' : 'membership.screens.mine.renewed', { scheme: renewing.schemeName }), color: 'success' })
    emit('renewed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const membershipRenewForm = useFormRef('membershipRenewForm')
</script>

<template>
  <UModal
    :open="!!renewing"
    :title="renewing ? t('membership.screens.mine.renew-title', { scheme: renewing.schemeName }) : ''"
    @update:open="v => { if (!v) emit('close') }"
  >
    <template #body>
      <UForm
        id="membership-renew"
        ref="membershipRenewForm"
        :state="choice"
        :validate="() => needs({ ...(choosing ? { lengthOptionId: choice.lengthOptionId } : {}), ...(asks?.asksFor ? { reference: choice.reference } : {}) })"
        class="space-y-4"
        novalidate
        @submit="renew"
      >
        <RefusalNotice :refusal="notice" />
        <UFormField
          v-if="choosing"
          name="lengthOptionId"
          :label="t('membership.screens.mine.choose-length')"
          :error="fieldRefusal('lengthOptionId')?.reason"
          required
        >
          <USelect
            v-model="choice.lengthOptionId"
            :items="asks!.options.map(o => ({ value: o.id, label: optionLabel(o) }))"
          />
        </UFormField>
        <p
          v-if="asks?.fee"
          class="text-sm"
        >
          {{ t('membership.screens.mine.fee', { amount: money(asks.fee) }) }}
        </p>
        <UFormField
          v-if="asks?.asksFor"
          name="reference"
          :label="asks.asksFor"
          :error="fieldRefusal('reference')?.reason"
          required
        >
          <UInput
            v-model="choice.reference"
            autocomplete="off"
            maxlength="254"
          />
          <template
            v-if="fieldRefusal('reference')"
            #error
          >
            <MembershipRefusalText
              :reason="refusal!.reason"
              :remedy="refusal!.remedy"
            />
          </template>
        </UFormField>
        <p class="text-sm text-muted">
          {{ t(asks?.endsByList ? 'membership.screens.mine.renew-help-list' : 'membership.screens.mine.renew-help') }}
        </p>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="membership-renew"
        :loading="membershipRenewForm?.loading"
        :label="t('membership.screens.mine.renew')"
      />
    </template>
  </UModal>
</template>
