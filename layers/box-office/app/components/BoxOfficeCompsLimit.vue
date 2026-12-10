<!-- How much of a performance's comp limit is given, as a bar and in words, with what is asked counted
     as if approved: amber near the limit, red past it, and the words say so too. -->
<script setup lang="ts">
const props = defineProps<{ night: CompNight, cap: number | null, label: string }>()
const { t } = useT()
const TONES = { 'no-limit': 'primary', 'within': 'primary', 'near': 'warning', 'over': 'error' } as const
const given = computed(() => props.cap === null
  ? t('box-office.comps.night.given', { given: props.night.givenCount })
  : t('box-office.comps.night.given-of', { given: props.night.givenCount, cap: props.cap }))
const asked = computed(() => {
  const { askedCount, givenCount, stand } = props.night
  if (!askedCount) return null
  return stand === 'over'
    ? t('box-office.comps.night.asked-over', { count: askedCount, over: givenCount + askedCount - props.cap! })
    : t('box-office.comps.night.asked', { count: askedCount })
})
</script>

<template>
  <div class="w-full space-y-1 sm:w-60">
    <p class="flex flex-wrap justify-between gap-x-2 text-xs">
      <span class="font-medium tabular-nums text-highlighted">{{ given }}</span>
      <span
        v-if="asked"
        class="tabular-nums"
        :class="night.stand === 'over' ? 'text-error' : 'text-muted'"
      >{{ asked }}</span>
    </p>
    <UProgress
      v-if="cap !== null"
      :model-value="Math.min(night.givenCount, cap)"
      :max="cap"
      :color="TONES[night.stand]"
      :aria-label="`${label}: ${given}`"
      size="sm"
    />
  </div>
</template>
