<!-- An election's details, who may vote and its timetable (screen 13, in one form for now): a new
     one is saved as a draft and opened; a draft or scheduled one is changed in place. Times are the
     theatre's. Who may vote starts from the setting (EL-19). -->
<script setup lang="ts">
import { LIMITS } from '../../shared/elections'
import type { ElectionView } from '../../shared/views'
import { electionInput } from '../../server/input'

const props = defineProps<{ election?: ElectionView }>()

const { t } = useT()
const { $api } = useNuxtApp()
// A share is typed as a percentage and stored in hundredths of one (as-built, EL-11).
const PERCENT = LIMITS.share / 100 // not-policy: hundredths of a per cent in one per cent
const list = '/console/elections'
const opened = ref<string | null>(null)
const back = computed(() => opened.value ? `${list}/${encodeURIComponent(opened.value)}` : props.election ? `${list}/${encodeURIComponent(props.election.id)}` : list)
const { data: electorate } = await useAPI<{ options: { value: string, label: string }[], defaults: string[] }>('/api/elections/electorate-options', {
  key: `elections:electorate-options:${props.election?.id ?? 'new'}`,
  query: props.election ? { id: props.election.id } : {},
})
const trail = computed(() => [{ label: t('elections.navigation.elections.label'), to: list }, ...(props.election ? [{ label: props.election.title, to: back.value }] : [])])

const fields = computed(() => [
  { name: 'title', label: t('elections.form.title'), kind: 'text' as const },
  { name: 'notice', label: t('elections.form.notice'), kind: 'textarea' as const, optional: true, help: t('elections.form.notice-help') },
  { name: 'electorateRefs', label: t('elections.form.electorate'), kind: 'requirements' as const, help: t('elections.form.electorate-help'), section: t('elections.form.electorate-section'), options: electorate.value?.options ?? [] },
  { name: 'nominationsOpenAt', label: t('elections.form.nominations-open'), kind: 'datetime' as const, optional: true, help: t('elections.form.nominations-help'), section: t('elections.form.timetable'), pairWithNext: true },
  { name: 'nominationsCloseAt', label: t('elections.form.nominations-close'), kind: 'datetime' as const, optional: true },
  { name: 'votingOpensAt', label: t('elections.form.voting-opens'), kind: 'datetime' as const, pairWithNext: true },
  { name: 'votingClosesAt', label: t('elections.form.voting-closes'), kind: 'datetime' as const },
  { name: 'quorumKind', label: t('elections.form.quorum'), kind: 'select' as const, section: t('elections.form.quorum-section'), options: (['none', 'count', 'share'] as const).map(k => ({ value: k, label: t(`elections.quorum-kinds.${k}`) })) },
  { name: 'quorumValue', label: t('elections.form.quorum-value'), kind: 'number' as const, help: t('elections.form.quorum-value-help'), showIf: (v: Record<string, unknown>) => v.quorumKind !== 'none' },
])

const e = props.election
const initial = {
  title: e?.title ?? '',
  notice: e?.notice ?? '',
  electorateRefs: [...(e?.electorateRefs ?? electorate.value?.defaults ?? [])],
  nominationsOpenAt: e?.nominationsOpenAt ?? null,
  nominationsCloseAt: e?.nominationsCloseAt ?? null,
  votingOpensAt: e?.votingOpensAt ?? null,
  votingClosesAt: e?.votingClosesAt ?? null,
  quorumKind: e?.quorumKind ?? 'none',
  quorumValue: e?.quorumValue && e.quorumKind === 'share' ? e.quorumValue / PERCENT : e?.quorumValue ?? null,
}

async function submit(values: Record<string, unknown>) {
  const share = values.quorumKind === 'share' && typeof values.quorumValue === 'number'
  const body = {
    ...values,
    notice: values.notice || null,
    quorumValue: values.quorumKind === 'none' ? null : share ? Math.round((values.quorumValue as number) * PERCENT) : values.quorumValue,
  }
  if (props.election) return $api(`/api/elections/${encodeURIComponent(props.election.id)}`, { method: 'PATCH', body })
  const made = await $api<{ id: string }>('/api/elections', { method: 'POST', body })
  opened.value = made.id
  // The form goes where `back` points once saved, so it must already name the new draft.
  await nextTick()
  return made
}
</script>

<template>
  <PageForm
    :title="election ? t('elections.form.edit-title') : t('elections.form.new-title')"
    :description="election ? undefined : t('elections.form.new-description')"
    :submit-label="election ? t('elections.form.save') : t('elections.form.create')"
    :schema="electionInput"
    :fields="fields"
    :initial="initial"
    :submit="submit"
    :return-to="back"
    :trail="trail"
    :saved-title="election ? undefined : t('elections.form.created')"
  />
</template>
