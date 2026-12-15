<!-- What a save found (rules W1 to W7), worded for the stage manager. A clash names the kind of
     commitment only, never its details. Nothing here stops a save. -->
<script setup lang="ts">
import type { CallWarning } from '../../shared/warnings'

const props = defineProps<{ warnings: CallWarning[], nameOf: (accountId: string) => string }>()
const { t } = useT()
const { time } = useDates()

function words(w: CallWarning): string {
  const name = w.accountId ? props.nameOf(w.accountId) : ''
  if (w.rule === 'W2') return t(`rehearsals.warnings.${w.level === 'maybe' ? 'maybe' : 'busy'}`, { name, from: w.from ? time(w.from) : '', to: w.to ? time(w.to) : '' })
  if (w.rule === 'W3') return t('rehearsals.warnings.elsewhere', { name, what: w.labelKey ? t(w.labelKey) : t('rehearsals.warnings.something') })
  if (w.rule === 'W4') return t('rehearsals.warnings.long-day', { name, hours: String(w.hours ?? '') })
  return t(`rehearsals.warnings.${w.rule.toLowerCase()}`, { name })
}
</script>

<template>
  <UAlert
    v-if="warnings.length"
    color="warning"
    variant="subtle"
    icon="i-lucide-triangle-alert"
    :title="t('rehearsals.warnings.title')"
  >
    <template #description>
      <ul class="list-disc space-y-1 ps-4">
        <li
          v-for="(w, i) in warnings"
          :key="i"
        >
          {{ words(w) }}
        </li>
      </ul>
    </template>
  </UAlert>
</template>
