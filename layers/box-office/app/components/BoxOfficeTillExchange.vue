<!-- An exchange to dearer tickets in the till's box office panel, sent from the booking's page: what
     is being exchanged and the difference due, which the till takes; Cancel drops it. -->
<script setup lang="ts">
import type { TillExchange } from '../utils/tillExchange'

/** `due` is the difference to pay, as money. */
defineProps<{ exchange: TillExchange, due: string, locked: boolean }>()
const emit = defineEmits<{ cancel: [] }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3 rounded-lg border border-default p-4">
    <h3 class="font-medium">
      {{ t('box-office.screens.panel.exchange.title', { reference: exchange.reference }) }}
    </h3>
    <p class="text-sm">
      {{ t('box-office.screens.panel.exchange.description', { count: exchange.lines.length }) }}
    </p>
    <p class="font-medium">
      {{ t('box-office.screens.panel.due', { amount: due }) }}
    </p>
    <UButton
      :label="t('box-office.screens.panel.exchange.cancel')"
      color="neutral"
      variant="link"
      :disabled="locked"
      @click="emit('cancel')"
    />
  </div>
</template>
