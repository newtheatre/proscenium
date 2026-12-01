<!-- The times picked on Find a time for a poll (F7): each can be taken off, and the poll sent once
     there are enough. -->
<script setup lang="ts">
import { SLOTS_MIN } from '../../shared/find'
import type { FindATime } from '../composables/useFindATime'

const props = defineProps<{ find: FindATime }>()
const emit = defineEmits<{ send: [] }>()
const { t } = useT()
const words = usePollWords()
const f = props.find
</script>

<template>
  <UCard
    :ui="{ body: 'space-y-3' }"
  >
    <h2 class="font-semibold text-highlighted">
      {{ t('availability.poll.picked', { count: f.picked.value.length }) }}
    </h2>
    <ul class="flex flex-wrap gap-2">
      <li
        v-for="s in f.picked.value"
        :key="`${s.date}-${s.start}`"
      >
        <UBadge
          color="neutral"
          variant="subtle"
          size="lg"
        >
          {{ words.when(s) }}
          <IconButton
            icon="i-lucide-x"
            :label="t('availability.poll.unpick', { when: words.when(s) })"
            size="xs"
            @click="f.pick(s)"
          />
        </UBadge>
      </li>
    </ul>
    <div class="flex flex-wrap items-center gap-3">
      <UButton
        icon="i-lucide-send"
        :label="t('availability.poll.send')"
        :disabled="f.picked.value.length < SLOTS_MIN"
        @click="emit('send')"
      />
      <span
        v-if="f.picked.value.length < SLOTS_MIN"
        class="text-sm text-muted"
      >{{ t('availability.poll.pick-more', { count: SLOTS_MIN }) }}</span>
    </div>
  </UCard>
</template>
