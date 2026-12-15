<!-- Add or change a contest (screen 14a): seats for a post (whose seats and candidate rules it takes)
     or a position named in words, counted by a seat method, or a motion. A contest keeps its kind once made. -->
<script setup lang="ts">
import { z } from 'zod'
import { LIMITS, SEAT_METHODS, THRESHOLDS } from '../../shared/elections'
import type { ContestView, SubjectOptionView } from '../../shared/views'
import { contestInput } from '../../server/input'

const props = defineProps<{ electionId: string, contest: ContestView | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { methodLabel } = useElectionWords()
const { data: settings } = usePublicSettings()
const { data: subjects } = useAPI<{ subjects: SubjectOptionView[] }>('/api/elections/subjects', { key: 'elections:subjects', immediate: false, watch: [open] })
const NONE = 'none'
const subjectOf = (ref: unknown) => subjects.value?.subjects.find(s => s.ref === ref)
// A seat contest's hidden wording may be empty; a motion's is then refused beside its field by the route.
const schema = contestInput.extend({ motionText: z.string().trim().max(LIMITS.motionText).nullable().optional() })
const isSeats = (v: Record<string, unknown>) => v.kind === 'seats'
const subjectItems = computed(() => [
  { value: NONE, label: t('elections.contest-form.subject-none') },
  ...(subjects.value?.subjects ?? []).map(s => ({ value: s.ref, label: s.label, group: s.kindLabel })),
])
const fields = computed(() => [
  ...(props.contest ? [] : [{ name: 'kind', label: t('elections.contest-form.kind'), kind: 'radio' as const, options: [{ value: 'seats', label: t('elections.contest-kinds.seats') }, { value: 'motion', label: t('elections.contest-kinds.motion') }] }]),
  ...(subjectItems.value.length > 1 ? [{ name: 'subjectRef', label: t('elections.contest-form.subject'), kind: 'select' as const, help: t('elections.contest-form.subject-help'), showIf: isSeats, options: subjectItems.value }] : []),
  { name: 'title', label: t('elections.contest-form.title'), kind: 'text' as const, help: t('elections.contest-form.title-help') },
  { name: 'seats', label: t('elections.contest-form.seats'), kind: 'number' as const, showIf: (v: Record<string, unknown>) => isSeats(v) && !subjectOf(v.subjectRef) },
  { name: 'method', label: t('elections.contest-form.method'), kind: 'select' as const, showIf: isSeats, options: SEAT_METHODS.map(m => ({ value: m, label: methodLabel(m) })) },
  { name: 'includeRon', label: t('elections.contest-form.ron'), kind: 'checkbox' as const, help: t('elections.contest-form.ron-help'), showIf: isSeats },
  { name: 'motionText', label: t('elections.contest-form.motion-text'), kind: 'textarea' as const, showIf: (v: Record<string, unknown>) => !isSeats(v) },
  { name: 'threshold', label: t('elections.contest-form.threshold'), kind: 'select' as const, showIf: (v: Record<string, unknown>) => !isSeats(v), options: THRESHOLDS.map(h => ({ value: h, label: t(`elections.thresholds.${h}`) })) },
])
const fresh = computed(() => ({ kind: 'seats', subjectRef: NONE, title: '', seats: 1, method: 'stv', includeRon: settings.value?.['elections.ballots.ron']?.value !== false, motionText: '', threshold: 'majority' }))
const initial = computed(() => {
  const c = props.contest
  if (!c) return fresh.value
  return { ...fresh.value, kind: c.kind, subjectRef: c.subjectRef ?? NONE, title: c.title, seats: c.seats, method: c.kind === 'seats' ? c.method : 'stv', includeRon: c.includeRon, motionText: c.motionText ?? '', threshold: c.threshold ?? 'majority' }
})

function submit(values: Record<string, unknown>) {
  // A post's own seats stand; its candidate rules and term are the server's defaults for it.
  const subject = subjectOf(values.subjectRef)
  const body = values.kind === 'seats'
    ? { kind: 'seats', subjectRef: subject?.ref ?? null, title: values.title, seats: subject?.seats ?? values.seats, method: values.method, includeRon: values.includeRon }
    : { kind: 'motion', title: values.title, motionText: values.motionText, threshold: values.threshold }
  return props.contest
    ? $api(`/api/elections/contests/${encodeURIComponent(props.contest.id)}`, { method: 'PATCH', body })
    : $api(`/api/elections/${encodeURIComponent(props.electionId)}/contests`, { method: 'POST', body })
}
</script>

<template>
  <PageForm
    :key="contest?.id ?? 'new'"
    v-model:open="open"
    always-panel
    :title="contest ? t('elections.contest-form.edit-title') : t('elections.contest-form.new-title')"
    :submit-label="contest ? t('elections.contest-form.save') : t('elections.contest-form.add')"
    :schema="schema"
    :fields="fields"
    :initial="initial"
    :submit="submit"
    :done="contest ? undefined : t('elections.contest-form.added')"
    @saved="emit('saved')"
  />
</template>
