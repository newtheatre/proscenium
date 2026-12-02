<!-- An approved budget's revisions: each line's amounts revised with a reason, newest last, with when. -->
<script setup lang="ts">
interface Revision { lineId: string, amountMinor: number, reason: string | null, setAt: number }

const props = defineProps<{ lines: { id: string, name: string }[], history: Revision[], currency: string }>()

const { t } = useT()
const { dateTime } = useDates()
const text = useBudgetText()
const revised = computed(() => props.lines.flatMap(l => props.history.filter(h => h.lineId === l.id && h.reason).map((h, n) => ({ key: `${l.id}-${n}`, name: l.name, ...h }))))
</script>

<template>
  <PageSection
    v-if="revised.length"
    :title="t('budgets.screens.budget.revisions')"
  >
    <ul class="space-y-2">
      <li
        v-for="r in revised"
        :key="r.key"
        class="text-sm"
      >
        <span class="font-medium">{{ r.name }}</span>: {{ text.money(r.amountMinor, currency) }} · {{ r.reason }} · <span class="text-muted">{{ dateTime(r.setAt) }}</span>
      </li>
    </ul>
  </PageSection>
</template>
