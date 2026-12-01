<!-- Merge suggestions (ID-49): each pair that may be one person, how sure, and why. Review opens the
     ordinary merge screen with both chosen; nothing merges from here. -->
<script setup lang="ts">
import type { MergeSuggestion, MergeSuggestionBand, MergeSuggestionSide } from '../composables/useMergeSuggestions'

defineProps<{ suggestions: MergeSuggestion[], reviewLink: (s: MergeSuggestion) => { path: string, query: Record<string, string> } }>()
const emit = defineEmits<{ dismiss: [suggestion: MergeSuggestion] }>()
const { t } = useT()
const { day } = useDates()

const TONE: Record<MergeSuggestionBand, 'warning' | 'info' | 'neutral'> = { strong: 'warning', likely: 'info', possible: 'neutral' }
const nameOf = (s: MergeSuggestionSide) => s.name || t('core.merges.unnamed')
const sideText = (s: MergeSuggestionSide) => s.claimed ? t('core.merge.since', { date: day(s.since) }) : t('core.picker.unclaimed')
const against = (reason: string) => reason === 'different-phones'
</script>

<template>
  <RecordList :label="t('core.navigation.merge-suggestions.label')">
    <RecordListItem
      v-for="s in suggestions"
      :key="`${s.keep.id}-${s.merge.id}`"
      icon="i-lucide-users"
      align="start"
    >
      <template #name>
        {{ t('core.merge-suggestions.pair', { first: nameOf(s.keep), second: nameOf(s.merge) }) }}
      </template>
      <template #description>
        <span class="block">{{ nameOf(s.keep) }}: {{ sideText(s.keep) }}<template v-if="s.keep.disabled">, {{ t('core.picker.disabled') }}</template></span>
        <span class="block">{{ nameOf(s.merge) }}: {{ sideText(s.merge) }}<template v-if="s.merge.disabled">, {{ t('core.picker.disabled') }}</template></span>
        <span class="mt-1 flex flex-wrap gap-1">
          <UBadge
            v-for="reason in s.reasons"
            :key="reason"
            size="sm"
            variant="subtle"
            :color="against(reason) ? 'neutral' : 'primary'"
            :icon="against(reason) ? 'i-lucide-minus' : 'i-lucide-plus'"
            :label="t(`core.merge-suggestions.reason.${reason}`)"
          />
        </span>
      </template>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <StatusBadge
          :tone="TONE[s.band]"
          :label="t(`core.merge-suggestions.band.${s.band}`)"
        />
        <UButton
          size="sm"
          icon="i-lucide-merge"
          :to="reviewLink(s)"
          :label="t('core.merge-suggestions.review')"
        />
        <UButton
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-lucide-x"
          loading-auto
          :label="t('core.merge-suggestions.dismiss')"
          @click="emit('dismiss', s)"
        />
      </div>
    </RecordListItem>
  </RecordList>
</template>
