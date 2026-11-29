<!-- Own times (screen P2, rule U4): for each person called, a later start or an earlier release than
     the call's; left empty, they keep the call's times. -->
<script setup lang="ts">
import { parseTime } from '@internationalized/date'
import type { SeenCall } from '../../server/schedule-view'
import type { CallForm } from '../utils/callForm'

const props = defineProps<{ call: SeenCall | null, nameOf: (accountId: string) => string }>()
const form = defineModel<CallForm>({ required: true })
const { t } = useT()
const who = computed(() => [...new Set([...form.value.people, ...(props.call?.people ?? []).filter(p => p.source === 'unit').map(p => p.accountId)])])
const timeOf = (value: string | undefined) => {
  try { return value ? parseTime(value) : undefined }
  catch { return undefined }
}
function set(accountId: string, part: 'from' | 'until', value: { toString: () => string } | null | undefined) {
  const was = form.value.times[accountId] ?? { from: '', until: '' }
  form.value.times = { ...form.value.times, [accountId]: { ...was, [part]: value ? value.toString().slice(0, 5) : '' } } // not-policy: hours and minutes
}
</script>

<template>
  <UFormField
    v-if="who.length"
    name="times"
    :label="t('rehearsals.planner.own-times')"
    :hint="t('core.form.optional')"
    :help="t('rehearsals.planner.own-times-help')"
  >
    <ul class="divide-y divide-default">
      <li
        v-for="accountId in who"
        :key="accountId"
        class="flex flex-wrap items-center gap-3 py-2"
      >
        <span class="min-w-32 flex-1 text-sm">{{ nameOf(accountId) }}</span>
        <UInputTime
          :model-value="timeOf(form.times[accountId]?.from)"
          :aria-label="t('rehearsals.planner.own-from', { name: nameOf(accountId) })"
          class="w-28"
          @update:model-value="set(accountId, 'from', $event)"
        />
        <UInputTime
          :model-value="timeOf(form.times[accountId]?.until)"
          :aria-label="t('rehearsals.planner.own-until', { name: nameOf(accountId) })"
          class="w-28"
          @update:model-value="set(accountId, 'until', $event)"
        />
      </li>
    </ul>
  </UFormField>
</template>
