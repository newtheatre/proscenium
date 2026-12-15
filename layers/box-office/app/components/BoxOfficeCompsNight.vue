<!-- One performance on the Complimentary tickets screen: how much of its limit is given, then the
     requests waiting for this person, their own still waiting, and every comp given, desk ones included. -->
<script setup lang="ts">
import type { CompEntry } from '../composables/useComps'

defineProps<{ night: CompNight, cap: number | null, busy: string | null, direct: boolean, canAsk: boolean }>()
const emit = defineEmits<{ act: [r: CompEntry, verb: 'approve' | 'decline' | 'withdraw'], ask: [performanceId: string] }>()
const { t } = useT()
const { dateTime } = useDates()
const { ticketsFor, allowanceLine, seats, how } = useCompWords()
const describe = (...parts: (string | null)[]) => parts.filter(Boolean).join(' · ')
const to = (r: CompEntry) => r.openable && r.orderId ? `/console/box-office/orders/${encodeURIComponent(r.orderId)}` : undefined
</script>

<template>
  <PageSection :title="`${night.show}, ${dateTime(night.startsAt)}`">
    <template #actions>
      <BoxOfficeCompsLimit
        :night="night"
        :cap="cap"
        :label="t('box-office.comps.night.limit')"
      />
      <UButton
        v-if="canAsk"
        size="sm"
        variant="outline"
        color="neutral"
        icon="i-lucide-plus"
        :label="t(`box-office.comps.night.ask${direct ? '-direct' : ''}`)"
        :aria-label="t(`box-office.comps.night.ask-for${direct ? '-direct' : ''}`, { performance: `${night.show}, ${dateTime(night.startsAt)}` })"
        @click="emit('ask', night.performanceId)"
      />
    </template>
    <RecordList :label="t('box-office.comps.night.list', { performance: `${night.show}, ${dateTime(night.startsAt)}` })">
      <RecordListItem
        v-for="r in night.waiting"
        :key="r.id"
        icon="i-lucide-hand"
        :name="ticketsFor(r)"
        :description="describe(seats(r), r.reason, how(r), allowanceLine(r))"
        align="start"
      >
        <span class="inline-flex flex-wrap gap-2">
          <UButton
            size="sm"
            variant="outline"
            loading-auto
            :disabled="busy === r.id"
            :label="t('box-office.comps.approve.button')"
            @click="emit('act', r, 'approve')"
          />
          <UButton
            size="sm"
            variant="outline"
            color="neutral"
            loading-auto
            :disabled="busy === r.id"
            :label="t('box-office.comps.decline.button')"
            @click="emit('act', r, 'decline')"
          />
        </span>
      </RecordListItem>
      <RecordListItem
        v-for="r in night.yours"
        :key="r.id"
        icon="i-lucide-hourglass"
        :name="ticketsFor(r)"
        :description="describe(seats(r), r.reason, t('box-office.comps.night.yours'))"
        align="start"
      >
        <span class="inline-flex flex-wrap items-center gap-2">
          <StatusBadge
            :tone="COMP_TONES[r.state]"
            :label="t(`box-office.comps.state.${r.state}`)"
          />
          <UButton
            v-if="r.state === 'requested'"
            size="sm"
            variant="outline"
            color="neutral"
            loading-auto
            :label="t('box-office.comps.withdraw.button')"
            @click="emit('act', r, 'withdraw')"
          />
        </span>
      </RecordListItem>
      <RecordListItem
        v-for="r in night.given"
        :key="r.id"
        :icon="r.route === 'booking' ? 'i-lucide-store' : 'i-lucide-gift'"
        :to="to(r)"
        :name="ticketsFor(r)"
        :description="describe(r.band, r.reason, how(r))"
        align="start"
      />
    </RecordList>
  </PageSection>
</template>
