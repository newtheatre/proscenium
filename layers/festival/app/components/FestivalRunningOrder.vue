<!-- A venue-day sheet's running order (VD-2): drop-in events first as opening hours, then by start,
     each with its line-up, access and how to get in. Drawn as a plain table so it prints; the Live
     sheet marks what is on now. -->
<script setup lang="ts">
import type { RunningItem } from '../../shared/sheet'

const props = defineProps<{ items: RunningItem[], current?: readonly string[] }>()
const { t } = useT()
const { time } = useDates()
// A day with no line-ups leaves the column out, so the sheet stays readable on a phone.
const lineUps = computed(() => props.items.some(i => i.lineUp.length))
const minutes = (i: RunningItem) => Math.round((i.endsAt - i.startsAt) / 60_000) // not-policy: milliseconds to minutes
</script>

<template>
  <p
    v-if="!items.length"
    class="text-muted print:text-black"
  >
    {{ t('festival.sheet.running.empty') }}
  </p>
  <table
    v-else
    class="w-full border-collapse text-sm"
  >
    <caption class="sr-only">
      {{ t('festival.sheet.running.title') }}
    </caption>
    <thead>
      <tr class="border-b-2 border-default print:border-black">
        <th class="py-2 pe-3 text-start">
          {{ t('festival.sheet.running.time') }}
        </th>
        <th class="py-2 pe-3 text-start">
          {{ t('festival.sheet.running.event') }}
        </th>
        <th class="py-2 pe-3 text-end">
          {{ t('festival.sheet.running.length') }}
        </th>
        <th
          v-if="lineUps"
          class="py-2 pe-3 text-start"
        >
          {{ t('festival.sheet.running.line-up') }}
        </th>
        <th class="py-2 text-start">
          {{ t('festival.sheet.running.notes') }}
        </th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="i in items"
        :key="i.id"
        class="border-b border-default align-top print:border-black"
        :class="[i.cancelled ? 'text-muted line-through print:text-black' : '', current?.includes(i.id) ? 'bg-elevated font-semibold' : '']"
        :aria-current="current?.includes(i.id) ? 'time' : undefined"
      >
        <td class="py-2 pe-3 whitespace-nowrap tabular-nums">
          {{ i.dropIn ? t('festival.public.open', { from: time(i.startsAt), until: time(i.endsAt) }) : time(i.startsAt) }}
        </td>
        <td class="py-2 pe-3 font-medium">
          {{ i.title }}
          <span
            v-if="i.cancelled"
            class="block text-xs no-underline"
          >{{ t('festival.public.cancelled') }}</span>
        </td>
        <td class="py-2 pe-3 text-end tabular-nums">
          {{ t('festival.sheet.running.minutes', { count: minutes(i) }) }}
        </td>
        <td
          v-if="lineUps"
          class="py-2 pe-3"
        >
          {{ i.lineUp.join(', ') }}
        </td>
        <td class="py-2">
          {{ [i.getIn ? t(`festival.get-in.${i.getIn}`) : null, ...i.access].filter(Boolean).join(' · ') }}
        </td>
      </tr>
    </tbody>
  </table>
</template>
