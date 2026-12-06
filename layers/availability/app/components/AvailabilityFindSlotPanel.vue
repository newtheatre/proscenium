<!-- A slot chosen on Find a time (AV-12): who is free, maybe, busy or unknown there, any room taken,
     and what to do with it: pick it for a poll, arrange a meeting, or turn it into a call. -->
<script setup lang="ts">
import type { ShownLevel } from '../../shared/levels'
import { SLOTS_MAX } from '../../shared/find'
import type { FindATime } from '../composables/useFindATime'

interface SlotTime { date: string, start: number, end: number }
const chosen = defineModel<SlotTime | null>('chosen', { required: true })
const props = defineProps<{ find: FindATime, canArrange: boolean }>()
const emit = defineEmits<{ arrange: [slot: SlotTime] }>()
const { t } = useT()
const dates = useDates()
const f = props.find
const offered = useTurnInto(() => f.choices.groupIds)
const ORDER: ShownLevel[] = ['free', 'maybe', 'busy', 'unknown']
const who = computed(() => chosen.value && f.found.value ? f.at(chosen.value.date, chosen.value.start, chosen.value.end) : null)
const takenHere = computed(() => chosen.value ? f.takenAt(chosen.value.date, chosen.value.start, chosen.value.end) : [])
function arrange(slot: SlotTime) {
  chosen.value = null
  emit('arrange', slot)
}
</script>

<template>
  <USlideover
    :open="!!chosen"
    :title="chosen ? `${dates.dayNamed(chosen.date)}, ${f.when(chosen)}` : ''"
    :description="t('availability.find.who-help')"
    @update:open="v => { if (!v) chosen = null }"
  >
    <template #body>
      <div
        v-if="who && chosen"
        class="space-y-5"
      >
        <div class="flex flex-wrap gap-2">
          <UButton
            :label="f.isPicked(chosen) ? t('availability.poll.picked-one') : t('availability.poll.pick')"
            :icon="f.isPicked(chosen) ? 'i-lucide-check' : 'i-lucide-plus'"
            :aria-pressed="f.isPicked(chosen)"
            :disabled="!f.isPicked(chosen) && f.picked.value.length >= SLOTS_MAX"
            color="neutral"
            variant="outline"
            @click="f.pick(chosen)"
          />
          <UButton
            v-if="canArrange && !offered.replacesMeeting.value"
            :label="t('availability.meeting.arrange')"
            icon="i-lucide-calendar-plus"
            color="neutral"
            variant="outline"
            @click="arrange(chosen)"
          />
          <AvailabilityTurnInto
            :group-ids="f.choices.groupIds"
            :body="{ date: chosen.date, start: chosen.start, end: chosen.end, title: null, groupIds: f.choices.groupIds, accountIds: f.choices.accountIds }"
          />
        </div>
        <AvailabilityUnder18Notes :late="f.lateAt(chosen)" />
        <UAlert
          v-for="(s, i) in takenHere"
          :key="i"
          :title="t('availability.find.room-taken-at', { when: f.when(s), what: s.label ?? t('availability.find.room-busy') })"
          icon="i-lucide-door-closed"
          color="warning"
          variant="subtle"
        />
        <section
          v-for="level in ORDER"
          :key="level"
          :aria-labelledby="`find-${level}`"
        >
          <h3
            :id="`find-${level}`"
            class="text-sm font-semibold text-highlighted"
          >
            {{ t(`availability.levels.${level}`) }} ({{ who[level].length }})
          </h3>
          <p
            v-if="!who[level].length"
            class="text-sm text-muted"
          >
            {{ t('availability.find.nobody') }}
          </p>
          <ul
            v-else
            class="mt-1 space-y-0.5 text-sm"
          >
            <li
              v-for="(p, i) in who[level]"
              :key="i"
            >
              {{ p.name || t('availability.sent.former') }}<em
                v-if="p.commitment"
                class="text-muted"
              >, {{ t(p.commitment) }}</em><em
                v-else-if="p.reason"
                class="text-muted"
              >, {{ p.reason }}</em>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </USlideover>
</template>
