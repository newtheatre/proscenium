<!-- Walk-up in the till's box office panel: the performance being sold, with the choice of another
     beside it and how many are left when it sells in one section; what is being sold is the slot. -->
<script setup lang="ts">
defineProps<{
  performance: { performanceId: string, title: string, startsAt: number }
  /** Seats left, when the performance sells in one section. */
  free: number | null
  choices: { value: string, label: string }[]
  locked: boolean
}>()
const performanceId = defineModel<string | undefined>('performanceId', { required: true })
const { t } = useT()
const { dateTime } = useDates()
</script>

<template>
  <section
    class="space-y-4"
    :aria-labelledby="`walk-up-${performance.performanceId}`"
  >
    <header class="flex flex-wrap items-center justify-between gap-2">
      <h3
        :id="`walk-up-${performance.performanceId}`"
        class="font-medium"
      >
        {{ t('box-office.screens.panel.walk-up', { title: performance.title, when: dateTime(performance.startsAt) }) }}
      </h3>
      <div class="flex flex-wrap items-center gap-2">
        <USelect
          v-if="choices.length > 1"
          v-model="performanceId"
          :items="choices"
          :disabled="locked"
          variant="ghost"
          icon="i-lucide-calendar"
          :aria-label="t('box-office.screens.panel.another')"
          class="min-w-0"
        />
        <UBadge
          v-if="free !== null"
          color="neutral"
          variant="outline"
          :label="t('box-office.screens.panel.left', { count: free })"
        />
      </div>
    </header>
    <slot />
  </section>
</template>
