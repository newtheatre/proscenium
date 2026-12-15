<!-- Connect a calendar (S14, I1): the choices switched on here. Google and Microsoft go to the
     provider's consent page and come back; a calendar address is pasted and read first. -->
<script setup lang="ts">
import type { ConnectionKind } from '../../shared/levels'
import { consentStart } from '../composables/useCalendars'

defineProps<{ offers: Record<ConnectionKind, boolean> }>()
const emit = defineEmits<{ saved: [id: string] }>()
const { t } = useT()
const PROVIDERS = ['google', 'microsoft'] as const
</script>

<template>
  <div class="space-y-6">
    <div
      v-if="offers.google || offers.microsoft"
      class="space-y-3"
    >
      <p class="text-sm text-muted">
        {{ t('availability.calendars.connect-choose') }}
      </p>
      <template
        v-for="p in PROVIDERS"
        :key="p"
      >
        <UButton
          v-if="offers[p]"
          :to="consentStart(p)"
          external
          block
          color="neutral"
          variant="outline"
          icon="i-lucide-calendar"
          :label="t(`availability.calendars.${p}`)"
        />
      </template>
    </div>
    <template v-if="offers.ics">
      <USeparator
        v-if="offers.google || offers.microsoft"
        :label="t('availability.calendars.or-address')"
      />
      <AvailabilityCalendarForm @saved="id => emit('saved', id)" />
    </template>
  </div>
</template>
