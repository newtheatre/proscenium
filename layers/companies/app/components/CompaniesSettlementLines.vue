<!-- One settlement version's figures (rules S2 to S4): the ticket money it was worked from, each line
     with its rounding, and the balance, as finance and the company's contacts both read it. -->
<script setup lang="ts">
import type { SettlementVersion } from '../../shared/views'

const props = defineProps<{ version: SettlementVersion }>()
const { t } = useT()
const { lineLabel, rounding, balanceWords } = useSettlementWords()
const { money } = useMoneyText()
const dates = useDates()
const facts = computed(() => [
  { label: t('companies.settlements.gross'), value: money(props.version.grossMinor, props.version.currency) },
  { label: t('companies.settlements.refunds'), value: money(props.version.refundsMinor, props.version.currency) },
  { label: t('companies.settlements.fees'), value: money(props.version.feesMinor, props.version.currency) },
  { label: t('companies.settlements.as-of'), value: dates.dateTime(props.version.statementAsOf) },
])
</script>

<template>
  <div class="space-y-4">
    <FactStrip :facts="facts" />
    <RecordList :label="t('companies.settlements.lines-label')">
      <RecordListItem
        v-for="line in version.lines"
        :key="line.id"
        :name="lineLabel(line)"
        :description="rounding(line, version.currency) ?? (line.kind === 'deposit-kept' ? t('companies.settlements.lines.deposit-kept-help') : undefined)"
      >
        <span class="tabular-nums">{{ money(line.amountMinor, version.currency) }}</span>
      </RecordListItem>
    </RecordList>
    <p class="font-medium">
      {{ balanceWords(version) }}
    </p>
  </div>
</template>
