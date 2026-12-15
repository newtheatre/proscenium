<!-- Find a time's choices (S7, AV-11): groups or people, dates, hours, a length and rooms. -->
<script setup lang="ts">
import { z } from 'zod'
import { clockOf, DAY_MINUTES, rowStarts } from '../../shared/grid'
import type { Choices, FindOptions } from '../composables/useFindATime'

const choices = defineModel<Choices>({ required: true })
const props = defineProps<{ options: FindOptions, refusal: ReturnType<ReturnType<typeof useRefusal>['toRefusal']> | null, searching: boolean }>()
const emit = defineEmits<{ find: [] }>()
const { t } = useT()

const schema = z.object({
  groupIds: z.array(z.string()),
  accountIds: z.array(z.string()),
  period: z.object({ start: z.string().min(1, t('availability.find.dates-needed')), end: z.string().min(1, t('availability.find.dates-needed')) }),
  hoursFrom: z.string(),
  hoursTo: z.string(),
}).refine(v => v.hoursTo > v.hoursFrom, { path: ['hoursTo'], message: t('availability.entry.until-after') })
  .refine(v => v.groupIds.length + v.accountIds.length > 0, { path: ['groupIds'], message: t('availability.find.who-needed') })

const step = computed(() => props.options.grid.step)
const times = computed(() => rowStarts(step.value).map(m => ({ label: clockOf(m), value: clockOf(m) })))
const ends = computed(() => [...rowStarts(step.value).slice(1), DAY_MINUTES].map(m => ({ label: clockOf(m), value: clockOf(m) })))
const LENGTHS = [30, 60, 90, 120, 150, 180, 240, 300, 360] // not-policy: lengths offered, in minutes
const lengths = computed(() => LENGTHS.filter(m => m % step.value === 0).map(m => ({ value: m, label: t('availability.find.length-minutes', { hours: Math.floor(m / 60), minutes: m % 60 }) }))) // not-policy: minutes in an hour
const groups = computed(() => props.options.groups.map(g => ({ value: g.id, label: g.label, description: g.hint })))
const spaces = computed(() => props.options.venues.flatMap(v => v.spaces.map(s => ({ value: s.id, label: v.spaces.length > 1 ? `${v.name}: ${s.name}` : v.name }))))
</script>

<template>
  <UForm
    :schema="schema"
    :state="choices"
    class="space-y-4"
    novalidate
    @submit="emit('find')"
  >
    <UFormField
      :label="t('availability.sent.groups')"
      name="groupIds"
    >
      <USelectMenu
        v-model="choices.groupIds"
        :items="groups"
        value-key="value"
        multiple
        :placeholder="t('availability.sent.groups-choose')"
      />
    </UFormField>
    <UFormField
      :label="t('availability.find.named')"
      :help="t('availability.find.named-help')"
      name="accountIds"
    >
      <AvailabilityFindPeople v-model="choices.accountIds" />
    </UFormField>
    <UFormField
      :label="t('availability.find.dates')"
      :help="t('availability.find.dates-help')"
      name="period"
      required
    >
      <FieldDateRange
        v-model="choices.period"
        :min="options.today"
      />
    </UFormField>
    <div class="flex gap-3">
      <UFormField :label="t('availability.find.from')">
        <USelect
          v-model="choices.hoursFrom"
          :items="times"
          class="w-28"
        />
      </UFormField>
      <UFormField
        :label="t('availability.find.until')"
        name="hoursTo"
      >
        <USelect
          v-model="choices.hoursTo"
          :items="ends"
          class="w-28"
        />
      </UFormField>
    </div>
    <UFormField :label="t('availability.find.length')">
      <USelect
        v-model="choices.length"
        :items="lengths"
      />
    </UFormField>
    <UFormField
      v-if="spaces.length"
      :label="t('availability.find.rooms')"
      :hint="t('availability.entry.optional')"
    >
      <USelectMenu
        v-model="choices.spaceIds"
        :items="spaces"
        value-key="value"
        multiple
        :placeholder="t('availability.find.rooms-choose')"
      />
    </UFormField>
    <UCheckbox
      v-if="choices.spaceIds.length"
      v-model="choices.roomOptional"
      :label="t('availability.find.room-optional')"
      :description="t('availability.find.room-optional-help')"
    />
    <RefusalNotice :refusal="refusal" />
    <UButton
      type="submit"
      icon="i-lucide-search"
      :label="t('availability.find.find')"
      :loading="searching"
    />
  </UForm>
</template>
