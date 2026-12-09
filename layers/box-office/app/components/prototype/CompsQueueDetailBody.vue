<!-- PROTOTYPE: the right-hand detail of variant D, shared by the side pane and the phone's sheet. -->
<script setup lang="ts">
import type { CompEntry } from '../../composables/useComps'

const props = defineProps<{ r: CompEntry, facts: { label: string, value: string | number }[], status: string, how: string, title: string | null, cap: number | null, given: number, after: number, waiting: boolean, sameNight: CompEntry[], busy: string | null }>()
const emit = defineEmits<{ act: [verb: 'approve' | 'decline' | 'withdraw'] }>()
const { ticketsFor } = useCompWords()
const over = computed(() => props.cap !== null && props.after > props.cap)
</script>

<template>
  <div class="divide-y divide-default">
    <div class="flex flex-wrap items-start gap-3 p-4">
      <div class="min-w-0 flex-1">
        <h2
          v-if="title"
          class="text-lg font-semibold text-highlighted"
        >
          {{ title }}
        </h2>
        <p class="text-sm text-muted">
          {{ how }}
        </p>
      </div>
      <StatusBadge
        :tone="COMP_TONES[r.state]"
        :label="status"
      />
    </div>
    <dl class="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-2">
      <div
        v-for="f in facts"
        :key="f.label"
      >
        <dt class="text-xs text-muted">
          {{ f.label }}
        </dt>
        <dd class="text-default">
          {{ f.value }}
        </dd>
      </div>
    </dl>
    <div
      v-if="cap !== null"
      class="space-y-2 p-4"
    >
      <div class="flex justify-between text-sm">
        <span class="text-muted">This performance's limit</span>
        <span class="tabular-nums font-medium text-highlighted">
          {{ waiting ? `${given} given, ${after} if approved` : `${given} given` }} of {{ cap }}
        </span>
      </div>
      <UProgress
        :model-value="Math.min(after, cap)"
        :max="cap"
        :color="over ? 'error' : after >= cap * 0.8 ? 'warning' : 'primary'"
        size="sm"
      />
      <p
        v-if="over"
        class="text-sm text-error"
      >
        Approving this goes over the limit by {{ after - cap }}.
      </p>
    </div>
    <div
      v-if="sameNight.length"
      class="p-4"
    >
      <h3 class="mb-2 text-xs font-medium uppercase text-muted">
        Also given for this performance
      </h3>
      <ul class="space-y-1.5 text-sm">
        <li
          v-for="o in sameNight"
          :key="o.id"
          class="flex items-center gap-2"
        >
          <UIcon
            :name="o.route === 'booking' ? 'i-lucide-store' : 'i-lucide-gift'"
            class="size-4 shrink-0 text-muted"
          />
          <span class="flex-1">{{ ticketsFor(o) }}</span>
          <span class="text-muted">{{ o.reason }}</span>
        </li>
      </ul>
    </div>
    <div class="flex flex-wrap justify-end gap-2 p-4">
      <template v-if="waiting">
        <UButton
          variant="outline"
          color="neutral"
          label="Decline"
          :disabled="busy === r.id"
          @click="emit('act', 'decline')"
        />
        <UButton
          label="Approve and send"
          :disabled="busy === r.id"
          @click="emit('act', 'approve')"
        />
      </template>
      <UButton
        v-else-if="r.state === 'requested'"
        variant="outline"
        color="neutral"
        label="Withdraw"
        @click="emit('act', 'withdraw')"
      />
      <UButton
        v-else-if="r.orderId"
        variant="outline"
        color="neutral"
        icon="i-lucide-external-link"
        :label="`Open booking ${r.reference ?? ''}`"
        :to="`/console/box-office/orders/${r.orderId}`"
      />
    </div>
  </div>
</template>
