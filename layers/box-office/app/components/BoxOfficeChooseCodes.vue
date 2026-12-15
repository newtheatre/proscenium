<!-- A pass code or a promo code on Choose tickets: one quiet line until somebody has one (Matt, 21 November 2026). -->
<script setup lang="ts">
import { injectChooseTickets } from '../composables/useChooseTickets'

const { t } = useT()
const { data, performanceId, extrasOpen, passes, passRefusal, promoInput, promo, promoRefusal, promoBusy, tryCode, dropCode } = injectChooseTickets()
</script>

<template>
  <UButton
    v-if="!extrasOpen"
    color="neutral"
    variant="link"
    icon="i-lucide-ticket-percent"
    :label="t(data!.passes.accepted ? 'box-office.book.extras.both' : 'box-office.book.extras.promo')"
    class="px-0"
    @click="extrasOpen = true"
  />
  <template v-else>
    <BoxOfficePassBox
      v-if="data!.passes.accepted"
      v-model="passes"
      start-open
      :performance-id="performanceId"
      :mine="data!.passes.mine"
      :wheelchair="data!.passes.wheelchair"
      :refusal="passRefusal"
    />
    <UFormField
      :label="t('box-office.book.promo.label')"
      name="promoCode"
      :error="promoRefusal?.reason"
      :help="promo ? t('box-office.book.promo.applied', { code: promo.code }) : undefined"
    >
      <div class="flex flex-wrap items-center gap-2">
        <UInput
          v-model="promoInput"
          :disabled="!!promo"
          autocomplete="off"
          maxlength="40"
          class="w-48"
          @keydown.enter.prevent="tryCode"
        />
        <UButton
          v-if="!promo"
          :label="t('box-office.book.promo.apply')"
          color="neutral"
          variant="outline"
          :loading="promoBusy"
          :disabled="!promoInput.trim()"
          @click="tryCode"
        />
        <UButton
          v-else
          :label="t('box-office.book.promo.remove')"
          color="neutral"
          variant="ghost"
          @click="dropCode"
        />
      </div>
    </UFormField>
  </template>
</template>
