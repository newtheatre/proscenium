<!-- An approved budget's revisions: each line's amounts revised with a reason, newest last, with when. -->
<script setup lang="ts">
interface Revision { lineId: string, amountMinor: number, reason: string | null, setAt: number }

const props = defineProps<{ lines: { id: string, name: string }[], history: Revision[], currency: string }>()

const { t } = useT()
const { dateTime } = useDates()
const text = useBudgetText()
const revised = computed(() => props.lines.flatMap(l => props.history.filter(h => h.lineId === l.id && h.reason).map(h => ({
  date: dateTime(h.setAt),
  title: t('budgets.screens.budget.revision', { line: l.name, amount: text.money(h.amountMinor, props.currency) }),
  description: h.reason ?? '',
  icon: 'i-lucide-dot',
}))))
</script>

<template>
  <PageSection
    v-if="revised.length"
    :title="t('budgets.screens.budget.revisions')"
  >
    <UTimeline
      :items="revised"
      size="xs"
      :ui="{ date: 'text-muted' }"
    />
  </PageSection>
</template>
