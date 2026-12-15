<!-- One call on the printable sheet (P6): times, heading, place, notes, the running order and who is
     called, each with their own times when they differ; a cancelled call says so, with its note. -->
<script setup lang="ts">
import type { PrintedCall } from '../../server/sheet-view'

defineProps<{ call: PrintedCall, heading: string, own: (p: PrintedCall['people'][number]) => string }>()
const { t } = useT()
const { time } = useDates()
</script>

<template>
  <article class="mb-3 break-inside-avoid rounded-lg border border-default p-3 print:rounded-none print:border-black">
    <div class="flex flex-wrap items-baseline gap-x-3">
      <p class="font-mono text-sm">
        {{ t('rehearsals.print.times', { from: time(call.startsAt), until: time(call.endsAt) }) }}
      </p>
      <h3
        class="font-semibold"
        :class="call.state === 'cancelled' && 'line-through'"
      >
        {{ heading }}
      </h3>
      <p
        v-if="call.place"
        class="text-sm"
      >
        {{ call.place }}
      </p>
    </div>
    <p
      v-if="call.state === 'cancelled'"
      class="mt-1 text-sm font-semibold"
    >
      {{ call.cancelNote ? t('rehearsals.print.cancelled-note', { note: call.cancelNote }) : t('rehearsals.print.cancelled') }}
    </p>
    <p
      v-if="call.notes"
      class="mt-1 whitespace-pre-line text-sm"
    >
      {{ call.notes }}
    </p>
    <div
      v-if="call.units.length"
      class="mt-2"
    >
      <h4 class="text-xs font-semibold uppercase text-muted print:text-black">
        {{ t('rehearsals.print.order') }}
      </h4>
      <ul class="text-sm">
        <li
          v-for="(u, i) in call.units"
          :key="i"
        >
          <span
            v-if="u.atLocal"
            class="font-mono"
          >{{ u.atLocal }}</span>
          {{ [u.label, u.name].filter(Boolean).join(' ') }}
        </li>
      </ul>
    </div>
    <div class="mt-2">
      <h4 class="text-xs font-semibold uppercase text-muted print:text-black">
        {{ t('rehearsals.print.called') }}
      </h4>
      <p
        v-if="!call.people.length"
        class="text-sm"
      >
        {{ t('rehearsals.print.nobody') }}
      </p>
      <ul
        v-else
        class="columns-2 text-sm"
      >
        <li
          v-for="(p, i) in call.people"
          :key="i"
        >
          {{ p.name }}<span
            v-if="own(p)"
            class="text-muted print:text-black"
          > ({{ own(p) }})</span>
        </li>
      </ul>
    </div>
  </article>
</template>
