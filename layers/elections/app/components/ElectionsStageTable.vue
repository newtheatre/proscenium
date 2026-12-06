<!-- A count's stages (screen 14d, and later screen 10): one column per stage with each option's votes
     and what moved to it, then a line for each candidate elected or excluded and at which stage. -->
<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { CountStage, CountView } from '../../shared/views'

const props = defineProps<{ count: CountView, title: string }>()

const { t } = useT()
const { language } = useDates()
// STV keeps votes in hundred-thousandths; marks and motions count whole papers.
const UNIT = props.count.method === 'stv' ? 100_000 : 1 // not-policy: the Order's five decimal places
const number = computed(() => new Intl.NumberFormat(language.value, { maximumFractionDigits: 5 }))
const votes = (v: number | undefined) => number.value.format((v ?? 0) / UNIT)
const nameOf = (id: string) => id === 'ron' ? t('elections.ballot.ron') : ['yes', 'no', 'abstain'].includes(id) ? t(`elections.ballot.answers.${id}`) : props.count.names[id] ?? id

interface Row { id: string, label: string, cells: Record<number, { total: string, moved: string | null }> }
const options = computed(() => [...new Set(props.count.stages.flatMap(s => Object.keys(s.totals)))])
function moved(stage: CountStage, id: string): string | null {
  const v = stage.transfers?.[id]
  return v ? `${v > 0 ? '+' : ''}${votes(v)}` : null
}
const rows = computed<Row[]>(() => options.value.map(id => ({
  id,
  label: nameOf(id),
  cells: Object.fromEntries(props.count.stages.map(s => [s.stage, { total: votes(s.totals[id]), moved: moved(s, id) }])),
})))
const columns = computed<TableColumn<Row>[]>(() => [
  { accessorKey: 'label', header: t('elections.stages.option') },
  ...props.count.stages.map(s => ({ id: `stage-${s.stage}`, header: t('elections.stages.stage', { stage: s.stage }), meta: { class: { th: 'text-right', td: 'text-right' } } })),
])
// "Alex Chen elected at stage 3 with 61.4 votes", and who was excluded where.
const lines = computed(() => {
  const { outcome, method, stages } = props.count
  if (method === 'motion') return [t(outcome.carried ? 'elections.results.carried' : 'elections.results.not-carried')]
  if (method !== 'stv') return outcome.elected.map(id => t('elections.stages.elected', { name: nameOf(id) }))
  return stages.flatMap(s => [
    ...(s.elected ?? []).map(id => t('elections.stages.elected-at', { name: nameOf(id), stage: s.stage, votes: votes(s.totals[id]) })),
    ...(s.excluded ?? []).map(id => t('elections.stages.excluded-at', { name: nameOf(id), stage: s.stage })),
  ])
})
const facts = computed(() => [
  { label: t('elections.stages.ballots'), value: props.count.ballots },
  { label: t('elections.stages.blank'), value: props.count.blank },
  { label: t('elections.stages.invalid'), value: props.count.invalid },
  ...(props.count.quota ? [{ label: t('elections.stages.quota'), value: votes(props.count.quota) }] : []),
])
</script>

<template>
  <div class="space-y-4">
    <FactStrip :facts="facts" />
    <UTable
      :data="rows"
      :columns="columns"
      :caption="t('elections.stages.caption', { title })"
      class="rounded-md border border-default"
    >
      <template
        v-for="s in count.stages"
        :key="s.stage"
        #[`stage-${s.stage}-cell`]="{ row }"
      >
        <span class="tabular-nums">{{ row.original.cells[s.stage]?.total }}</span>
        <span
          v-if="row.original.cells[s.stage]?.moved"
          class="ms-1 text-xs text-muted tabular-nums"
        >({{ row.original.cells[s.stage]?.moved }})</span>
      </template>
    </UTable>
    <ul
      v-if="lines.length"
      class="list-disc space-y-1 ps-5 text-sm"
    >
      <li
        v-for="line in lines"
        :key="line"
      >
        {{ line }}
      </li>
    </ul>
  </div>
</template>
