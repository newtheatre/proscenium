<!-- The members' home card (EL-34): the elections the person can vote in now and has not, each with a way to vote. -->
<script setup lang="ts">
import type { MyElections } from '../../shared/views'

const props = defineProps<{ count?: number }>()
const { t } = useT()
const { dateTime } = useDates()
const { data } = await useAPI<MyElections>('/api/elections/me', { key: 'elections:me' })
const waiting = computed(() => (data.value?.open ?? []).filter(e => e.state === 'voting' && !e.voted))
</script>

<template>
  <ul
    v-if="props.count && waiting.length"
    class="space-y-3"
  >
    <li
      v-for="e in waiting"
      :key="e.id"
      class="space-y-2"
    >
      <p class="font-medium">
        {{ t('elections.home.vote', { title: e.title }) }}
      </p>
      <p class="text-sm text-muted">
        {{ t('elections.home.closes', { when: dateTime(e.closesAt) }) }}
      </p>
      <UButton
        :to="`/elections/${encodeURIComponent(e.id)}/vote`"
        :label="t('elections.home.vote-action')"
        color="neutral"
        variant="outline"
        trailing-icon="i-lucide-arrow-right"
      />
    </li>
  </ul>
</template>
