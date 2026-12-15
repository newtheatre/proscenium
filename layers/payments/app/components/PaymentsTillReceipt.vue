<!-- The till's receipt, beside the panels or in a sheet: the sale's lines (or the one just paid for), the
     discounts, the total, who the receipt goes to, the ways to pay or the split plan, and the payment step. -->
<script setup lang="ts">
import { methodIcon } from '../../shared/till'
import { injectPaymentsTill } from '../composables/usePaymentsTill'

const { t } = useT()
const { basket, split, sale: s, payment: p, money: m, refusal } = injectPaymentsTill()
const { money } = m
const { groups, shown, pricing, price, total, stale, summing, receiptNeeded, panelActions } = basket
const { splitting, isSplit, receiptTo, owners, people, units, persons, planIncomplete, paying, canSplit, startSplit } = split
const { sale, finished, afterTo, sending, sendAfter, nextCustomer, taking, takePayment } = s
const { methods, waiting, methodLabel, payable, payWith, payPerson } = p
</script>

<template>
  <div class="space-y-4">
    <template v-if="!sale || shown.length">
      <PaymentsTillLines
        v-if="shown.length"
        :groups="shown"
        :locked="!!sale"
        :money="money"
      />
      <PaymentsTillFinished
        v-else-if="finished"
        v-model:to="afterTo"
        :amount-minor="finished.amountMinor"
        :change-minor="finished.changeMinor"
        :split="finished.split"
        :receipt-sent="finished.receiptSent"
        :sending="sending"
        :money="money"
        @send="sendAfter"
        @next="nextCustomer"
      />
      <p
        v-else
        class="text-sm text-muted"
      >
        {{ t('payments.screens.till.nothing-yet') }}
      </p>
    </template>

    <PaymentsTillDiscounts
      v-if="!sale && groups.length"
      :pricing="pricing"
      :price="price"
      @update:pricing="next => Object.assign(pricing, next)"
    />

    <p
      v-if="sale || !finished || groups.length"
      class="flex items-baseline justify-between"
      :class="sale ? undefined : 'border-t border-default pt-3'"
      aria-live="polite"
    >
      <span class="text-lg font-semibold">{{ t('payments.screens.till.total') }}</span>
      <span class="text-3xl font-semibold tabular-nums text-highlighted">{{ money(sale ? sale.amountMinor : total) }}</span>
    </p>

    <RefusalNotice :refusal="refusal" />

    <!-- The receipt for a sale that is not split, with any tickets on it: before paying, or
         while it is being paid. A split sale has one for each person instead. -->
    <UFormField
      v-if="!isSplit && !splitting && (sale || groups.length) && methods.length && !waiting"
      :label="t('payments.screens.till.receipt-to')"
      :hint="receiptNeeded ? undefined : t('payments.screens.optional')"
      :required="receiptNeeded"
      :help="receiptNeeded && !receiptTo[0] ? t('payments.screens.till.receipt-needed') : undefined"
    >
      <PaymentsReceiptTo
        v-model="receiptTo[0]"
        :disabled="taking"
      />
    </UFormField>

    <!-- Splitting, before anything is taken: each item is given to a person, and each person
         pays for their own. The basket stays as it is until someone pays. -->
    <template v-if="!sale && splitting && methods.length">
      <PaymentsTillSplitPlan
        v-model:owners="owners"
        v-model:people="people"
        :units="units"
        :busy="taking"
        :money="money"
      />
      <PaymentsTillPeople
        v-model:receipt-to="receiptTo"
        :persons="persons"
        :methods="methods"
        :method-label="methodLabel"
        :method-icon="methodIcon"
        :busy="taking || !payable || planIncomplete || (receiptNeeded && persons.some(person => !receiptTo[person.position]))"
        :paying="paying"
        :money="money"
        @pay="payPerson"
      />
      <UButton
        color="neutral"
        variant="link"
        icon="i-lucide-arrow-left"
        :disabled="taking"
        :label="t('payments.screens.till.split-back')"
        @click="startSplit(false)"
      />
    </template>
    <!-- Nothing being paid yet: the ways to pay, one press each. -->
    <PaymentsTillWays
      v-else-if="!sale && !(finished && !groups.length)"
      :methods="methods"
      :method-label="methodLabel"
      :total-minor="total"
      :payable="payable"
      :busy="taking"
      :can-split="canSplit"
      :actions="panelActions"
      :pricing="stale || summing"
      :money="money"
      @pay="payWith"
      @take="takePayment"
      @split="startSplit(true)"
    />
    <PaymentsTillPayment v-else-if="sale" />
  </div>
</template>
