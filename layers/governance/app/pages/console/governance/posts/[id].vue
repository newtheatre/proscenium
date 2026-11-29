<!-- Post (part 5): what the post is, its seats and term rule, and every term of it, current and past,
     newest first. "Record a term" is the main action; editing and archiving the post are in the menu. -->
<script setup lang="ts">
import type { BodyRow, PostRow, TermRow } from '../../../../../shared/governance'

definePageMeta({ layout: 'console' })

interface PostView { post: PostRow, body: BodyRow, terms: TermRow[], requirements: { ref: string, label: string | null }[], mayEdit: boolean, mayManageTerms: boolean, mayManageHandover: boolean }

const { t, te } = useT()
const { day } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.id))
const path = computed(() => `/api/governance/posts/${encodeURIComponent(id.value)}`)
const { data, status, error, refresh } = await useAPI<PostView>(() => path.value, { key: `governance:post:${id.value}` })
const dialogs = useTemplateRef('dialogs')
const archiving = useArchiving(() => path.value, () => data.value?.post.name ?? '', refresh)
const trail = computed(() => data.value
  ? [{ label: t('governance.navigation.committee.label'), to: '/console/governance' }, { label: data.value.body.name, to: `/console/governance/bodies/${encodeURIComponent(data.value.body.id)}` }]
  : [])
const tabs = computed(() => [{ id: 'terms', label: t('governance.post-record.tab.terms') }, ...(data.value?.mayManageHandover ? [{ id: 'checklist', label: t('governance.checklist.tab') }] : [])])
const primary = computed(() => data.value?.mayManageTerms && !data.value.post.archived && !data.value.body.archived ? { label: t('governance.committee.record'), icon: 'i-lucide-user-plus' } : undefined)
const { act: openAct, refusal: openRefusal } = useGovernanceAct()
async function openHandover() {
  const opened = await openAct<{ id: string }>(`${path.value}/handover`, { method: 'POST', body: {} })
  if (opened) await navigateTo(`/console/governance/handover/${encodeURIComponent(opened.id)}`)
}
const actions = computed(() => {
  const d = data.value
  if (!d) return []
  const handover = d.mayManageHandover && !d.post.archived ? [[{ label: t('governance.committee.open-handover'), icon: 'i-lucide-package-open', onSelect: openHandover }]] : []
  const edit = d.mayEdit ? [[{ label: t('governance.committee.edit-post'), icon: 'i-lucide-pencil', onSelect: () => dialogs.value?.edit(d.post) }], [archiving.item(d.post.archived)]] : []
  return [...handover, ...edit]
})
// A fact's label arrives as its translation key.
const holdersMust = computed(() => (data.value?.requirements ?? [])
  .map(r => r.label ? (te(r.label) ? t(r.label) : r.label) : t('governance.post-record.requirement-off')).join(', '))
const summary = computed(() => {
  const p = data.value?.post
  if (!p) return []
  return [
    { label: t('governance.post-record.seats'), value: String(p.seats) },
    { label: t('governance.post-record.holders'), value: String(data.value!.terms.filter(x => x.state === 'in-office').length) },
    { label: t('governance.post-form.term-rule'), value: p.termRule === 'days' ? t('governance.post-record.days', { count: p.termDays ?? 0 }) : t(`governance.term-rules.${p.termRule}`) },
    { label: t('governance.post-form.role-address'), value: p.roleAddress ?? t('governance.post-record.no-address') },
    { label: t('governance.post-record.requirements'), value: holdersMust.value || t('governance.post-record.no-requirements') },
  ]
})
const endTerm = (post: PostRow, term: TermRow) => dialogs.value?.end(post, { termId: term.id, name: term.name, startsOn: term.startsOn, lastDay: term.endsOn })
const recordStatus = computed(() => data.value?.post.archived ? { label: t('governance.committee.archived'), tone: 'neutral' as const } : undefined)
const TONES = { 'in-office': 'success', 'upcoming': 'info', 'ended': 'neutral' } as const
function termLine(term: TermRow): string {
  const to = term.lastDay ? day(term.lastDay) : t('governance.post-record.open-ended')
  return [t(`governance.capacities.${term.capacity}`), t('governance.post-record.dates', { from: day(term.startsOn), to }), term.endReason ? t(`governance.end-reasons.${term.endReason}`) : null].filter(Boolean).join(' · ')
}
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageRecord
        :title="d.post.name"
        :status="recordStatus"
        :primary="primary"
        :actions="actions"
        :summary="summary"
        record-type="governance.post"
        :record-id="d.post.id"
        :tabs="tabs"
        :trail="trail"
        @primary="dialogs?.record(d.post)"
      >
        <template #tab-terms>
          <div class="space-y-4">
            <RefusalNotice :refusal="archiving.refusal.value ?? openRefusal" />
            <p
              v-if="d.post.description"
              class="text-muted"
            >
              {{ d.post.description }}
            </p>
            <RecordList
              v-if="d.terms.length"
              :label="t('governance.post-record.tab.terms')"
            >
              <RecordListItem
                v-for="term in d.terms"
                :key="term.id"
                icon="i-lucide-user-round"
                :name="term.name"
                :description="termLine(term)"
                :muted="term.state === 'ended'"
              >
                <StatusBadge
                  :tone="TONES[term.state]"
                  :label="t(`governance.term-states.${term.state}`)"
                />
                <StatusBadge
                  v-if="term.state !== 'ended' && !term.showName"
                  tone="neutral"
                  :label="t('governance.committee.name-hidden')"
                />
                <RowActions
                  v-if="d.mayManageTerms && term.state !== 'ended' && !term.endedOn"
                  :items="[{ label: t('governance.committee.end'), icon: 'i-lucide-user-minus', onSelect: () => endTerm(d.post, term) }]"
                  :label="t('governance.post-record.term-actions', { name: term.name })"
                />
              </RecordListItem>
            </RecordList>
            <EmptyState
              v-else
              icon="i-lucide-user-round"
              :title="t('governance.post-record.no-terms.title')"
              :description="t('governance.post-record.no-terms.description')"
            />
          </div>
        </template>
        <template #tab-checklist>
          <GovernanceChecklistEditor :post-id="d.post.id" />
        </template>
      </PageRecord>
      <GovernancePostDialogs
        ref="dialogs"
        @saved="refresh()"
      />
    </template>
  </DataBoundary>
</template>
