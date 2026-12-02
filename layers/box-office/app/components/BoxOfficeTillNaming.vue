<!-- A member or holder ticket at the till names who it is for, by card, name or a typed reference,
     before it joins the sale. -->
<script setup lang="ts">
import type { Holder } from './BoxOfficeHolderPicker.vue'
import { keyOf, useCounter, type PerformanceRow } from '../composables/useTillCounter'

defineProps<{ row: PerformanceRow, performanceId: string, locked: boolean }>()

const { t } = useT()
const { quantities, holders, references, removed, rowLabel, setHolder, setReference, removeAt, unnamed } = useCounter()
</script>

<template>
  <div
    class="space-y-2 rounded-lg border border-default p-3"
  >
    <h4 class="text-sm font-medium">
      {{ t(row.companion ? 'box-office.screens.panel.holder.companion-heading' : 'box-office.screens.panel.holder.heading', { type: rowLabel(row) }) }}
    </h4>
    <div
      v-for="n in quantities[keyOf(row)]"
      :key="`${removed} ${n}`"
      class="space-y-1"
    >
      <BoxOfficeHolderPicker
        v-if="!references[keyOf(row)]?.[n - 1]?.trim()"
        :model-value="holders[keyOf(row)]?.[n - 1]"
        :performance-id="performanceId"
        :ticket-type-id="row.ticketTypeId"
        :label="t(row.companion ? 'box-office.screens.panel.holder.companion-ticket' : 'box-office.screens.panel.holder.ticket', { n })"
        :companion="row.companion"
        :disabled="locked"
        :remove-label="t(row.companion ? 'box-office.screens.panel.holder.companion-remove' : 'box-office.screens.panel.holder.remove', { n })"
        @update:model-value="(h: Holder | undefined) => setHolder(row, n - 1, h)"
        @remove="removeAt(row, n - 1)"
      />
      <div
        v-if="row.reference && !holders[keyOf(row)]?.[n - 1]"
        class="flex items-center gap-2"
      >
        <UInput
          :model-value="references[keyOf(row)]?.[n - 1] ?? ''"
          :aria-label="t('box-office.screens.panel.reference', { label: row.reference.noun ?? row.reference.field ?? row.reference.label, n })"
          :placeholder="t('box-office.screens.panel.holder.or-reference', { label: row.reference.noun ?? row.reference.field ?? row.reference.label })"
          :disabled="locked"
          autocomplete="off"
          maxlength="64"
          class="block w-64"
          @update:model-value="setReference(row, n - 1, String($event))"
        />
        <!-- With a reference typed the picker, and its bin, are hidden. -->
        <IconButton
          v-if="references[keyOf(row)]?.[n - 1]?.trim()"
          icon="i-lucide-trash-2"
          :label="t('box-office.screens.panel.holder.remove', { n })"
          :disabled="locked"
          @click="removeAt(row, n - 1)"
        />
      </div>
    </div>
    <p
      v-if="unnamed(row)"
      class="text-sm text-warning"
      role="status"
    >
      {{ t(row.companion ? 'box-office.screens.panel.holder.companion-needed' : 'box-office.screens.panel.holder.needed', { count: unnamed(row) }) }}
    </p>
  </div>
</template>
