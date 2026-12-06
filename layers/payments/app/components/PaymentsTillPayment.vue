<!-- The till's payment step, on the receipt while a payment is taken: what is still due, the reader's
     answer, the ways to pay (or each person of a split sale), the way picked, and cancel or give back. -->
<script setup lang="ts">
import { methodIcon, methodKey as key } from '../../shared/till'
import { injectPaymentsTill } from '../composables/usePaymentsTill'

const { t } = useT()
const { split, sale: s, payment: p, money: m } = injectPaymentsTill()
const { money, currency } = m
const { isSplit, persons, receiptTo, paying, payingFor } = split
const { paidInPart, due, payment, result, taking } = s
const { methods, waiting, waitingActions, chosen, shared, methodLabel, tendered, otherNote, readerId, contactless, taken, change, quickTender, choose, payPerson, pay, tender, back, cancel, giveBack } = p
</script>

<template>
  <div class="space-y-4">
    <template v-if="paidInPart">
      <p class="font-medium">
        {{ t('payments.screens.till.due', { amount: money(due) }) }}
      </p>
      <p class="text-sm text-muted">
        {{ t('payments.screens.till.paid-so-far', { amount: money(payment?.paidMinor ?? 0) }) }}
      </p>
    </template>

    <UAlert
      v-if="result?.kind === 'declined'"
      color="warning"
      icon="i-lucide-circle-x"
      :title="t('payments.screens.till.declined')"
      :description="t('payments.screens.till.declined-help')"
    />
    <UAlert
      v-else-if="waiting"
      color="info"
      icon="i-lucide-loader"
      :title="t('payments.screens.till.waiting')"
      :description="t('payments.screens.till.waiting-help')"
      :actions="waitingActions"
      :ui="{ actions: 'grid auto-cols-fr grid-flow-col gap-2 sm:w-fit' }"
    />

    <template v-if="!waiting">
      <p
        v-if="!methods.length"
        class="text-sm text-muted"
      >
        {{ t('payments.screens.till.no-methods') }}
      </p>

      <!-- A split sale: each person pays for their own items, in any order. -->
      <PaymentsTillPeople
        v-if="isSplit && methods.length && !chosen"
        v-model:receipt-to="receiptTo"
        :persons="persons"
        :methods="methods"
        :method-label="methodLabel"
        :method-icon="methodIcon"
        :busy="taking"
        :paying="paying"
        :money="money"
        @pay="payPerson"
      />
      <p
        v-if="isSplit && chosen && payingFor"
        class="font-medium"
      >
        {{ t('payments.screens.till.paying-for', { n: payingFor.position, amount: money(payingFor.amountMinor) }) }}
      </p>

      <!-- No way picked yet, or the last one is finished with: each is a button. -->
      <div
        v-if="methods.length && !chosen && !isSplit"
        role="group"
        :aria-label="t('payments.screens.till.how')"
        class="space-y-2"
      >
        <p class="text-sm font-medium">
          {{ t('payments.screens.till.how') }}
        </p>
        <UButton
          v-for="way in methods"
          :key="key(way)"
          block
          size="lg"
          color="neutral"
          variant="outline"
          class="justify-start"
          :icon="methodIcon(way)"
          :disabled="taking"
          @click="choose(way)"
        >
          <span class="flex-1 text-start">{{ methodLabel(way) }}</span>
          <span
            v-if="!shared(way) && way.method !== 'cash'"
            class="text-sm text-muted"
          >{{ way.label }}</span>
          <UBadge
            v-if="way.mode === 'test'"
            color="warning"
            variant="subtle"
            :label="t('payments.screens.providers.test-mode')"
          />
        </UButton>
      </div>

      <PaymentsTillMethod
        v-if="chosen"
        v-model:tendered="tendered"
        v-model:note="otherNote"
        v-model:reader="readerId"
        v-model:contactless="contactless"
        :method="chosen"
        :label="methodLabel(chosen)"
        :provider="!shared(chosen) && chosen.method !== 'cash' ? chosen.label : null"
        :taken-minor="taken"
        :change="change"
        :quick="quickTender"
        :busy="taking"
        :back="methods.length > 1 || isSplit ? t(isSplit ? 'payments.screens.till.back-to-people' : 'payments.screens.till.another-way') : null"
        :currency="currency"
        :money="money"
        @pay="pay"
        @tender="tender"
        @back="back"
      />
    </template>

    <!-- Money taken for part of the sale stays with it: the rest is taken, or what was taken is given back. -->
    <UButton
      v-if="paidInPart"
      block
      color="neutral"
      variant="ghost"
      :disabled="taking || waiting"
      :label="t('payments.screens.till.give-back-button')"
      @click="giveBack"
    />
    <UButton
      v-else
      block
      color="neutral"
      variant="ghost"
      :disabled="taking"
      :label="t('payments.screens.till.cancel-button')"
      @click="cancel"
    />
  </div>
</template>
