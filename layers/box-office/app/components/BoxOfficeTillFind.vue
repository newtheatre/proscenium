<!-- The till's one search box: a booking to collect by reference, desk code or name, or a pass; several
     bookings under one name are listed to pick from. -->
<script setup lang="ts">
import { injectTillFound, type TillOrder } from '../composables/useTillFound'

defineProps<{ locked: boolean }>()

const { t } = useT()
const { query, order, matches, searched, busy, about, find } = injectTillFound()
function pick(m: TillOrder) {
  order.value = m
  matches.value = []
}
</script>

<template>
  <div class="space-y-4">
    <UForm
      :state="{ query }"
      :validate="() => needs({ query })"
      novalidate
      @submit="find()"
    >
      <!-- The buttons sit on the box's own row, so the help line under it cannot push them out of line. -->
      <UFormField
        name="query"
        :label="t('box-office.screens.panel.find-label')"
        :help="t('box-office.screens.panel.find-help')"
      >
        <div class="flex gap-2">
          <UInput
            v-model="query"
            class="flex-1"
            :disabled="locked"
            autocomplete="off"
          />
          <UButton
            type="submit"
            :label="t('box-office.screens.panel.find')"
            icon="i-lucide-search"
            :loading="busy"
            :disabled="locked"
          />
          <CodeScanButton
            icon-only
            :disabled="locked"
            @scanned="(code: string) => { query = code; find() }"
          />
        </div>
      </UFormField>
    </UForm>
    <ul
      v-if="!order && matches.length"
      class="space-y-2"
      :aria-label="t('box-office.screens.panel.matches')"
    >
      <li
        v-for="m in matches"
        :key="m.orderId"
      >
        <UButton
          color="neutral"
          variant="outline"
          class="w-full justify-between"
          :disabled="locked"
          @click="pick(m)"
        >
          <span class="flex flex-col items-start text-left">
            <span class="font-medium">{{ t('box-office.screens.panel.order', { reference: m.reference }) }}</span>
            <span class="text-sm text-muted">{{ about(m) }}</span>
          </span>
          <StatusBadge v-bind="tillStateBadge(m.state, t)" />
        </UButton>
      </li>
    </ul>
    <p
      v-if="searched && !order && !matches.length"
      class="text-sm text-muted"
    >
      {{ t('box-office.screens.panel.none') }}
    </p>
  </div>
</template>
