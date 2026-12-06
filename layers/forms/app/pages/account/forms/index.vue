<!-- My forms (FB-304): what the person has started, to carry on with, and what they have sent,
     with its reference. It sits in the account, so an audience member is never sent to a members'
     screen to find a form they answered. -->
<script setup lang="ts">
interface Mine {
  drafts: { responseId: string, title: string, slug: string, open: boolean, updatedAt: number }[]
  reviews: { assignmentId: string, title: string, reference: string, about: string | null, first: string | null, stage: string, mode: 'scores' | 'vote', status: 'assigned' | 'submitted', released: boolean }[]
  sent: { responseId: string, reference: string, title: string, slug: string, submittedAt: number, progress: { status: string, kind: string, canChange: boolean } | null, elsewhere: boolean }[]
}
const { t } = useT()
const { dateTime } = useDates()
const { data, status, error, refresh } = await useAPI<Mine>('/api/forms/mine', { key: 'forms:mine' })
// A response its host now lists on its own page (a proposal under My entries) is found there instead.
const sent = computed(() => (data.value?.sent ?? []).filter(s => !s.elsewhere))
</script>

<template>
  <PageFrame
    :title="t('forms.navigation.mine.label')"
    :description="t('forms.screens.mine.help')"
    :trail="[{ label: t('core.account.title'), to: '/account' }]"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data || (!data.drafts.length && !sent.length && !data.reviews.length)"
        icon="i-lucide-file-text"
        :title="t('forms.screens.mine.none')"
        :description="t('forms.screens.mine.none-help')"
      />
      <div
        v-else
        class="space-y-6"
      >
        <PageSection
          v-if="data.reviews.length"
          :title="t('forms.screens.mine.reviews')"
        >
          <RecordList
            :label="t('forms.screens.mine.reviews')"
            flush
          >
            <RecordListItem
              v-for="r in data.reviews"
              :key="r.assignmentId"
              :to="`/account/forms/review/${r.assignmentId}`"
              :name="[r.about, r.first].filter(Boolean).join(': ') || r.title"
              :description="[r.about || r.first ? r.title : '', t('forms.screens.mine.review-of', { reference: r.reference, stage: r.stage })].filter(Boolean).join(' · ')"
            >
              <StatusBadge
                :tone="r.status === 'submitted' ? 'success' : 'warning'"
                :label="t(r.status === 'submitted' ? 'forms.screens.mine.review-done' : r.mode === 'vote' ? 'forms.screens.mine.review-vote' : 'forms.screens.mine.review-marks')"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
        <PageSection
          v-if="data.drafts.length"
          :title="t('forms.screens.mine.drafts')"
        >
          <RecordList
            :label="t('forms.screens.mine.drafts')"
            flush
          >
            <RecordListItem
              v-for="d in data.drafts"
              :key="d.responseId"
              :to="d.open ? `/forms/${d.slug}` : undefined"
              :name="d.title"
              :description="d.open ? t('forms.screens.mine.last-changed', { when: dateTime(d.updatedAt) }) : t('forms.screens.mine.closed')"
            >
              <StatusBadge
                :tone="d.open ? 'warning' : 'neutral'"
                :label="d.open ? t('forms.screens.mine.unfinished') : t('forms.screens.status.closed')"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
        <PageSection
          v-if="sent.length"
          :title="t('forms.screens.mine.sent')"
        >
          <RecordList
            :label="t('forms.screens.mine.sent')"
            flush
          >
            <RecordListItem
              v-for="s in sent"
              :key="s.responseId"
              :to="`/account/forms/${s.responseId}`"
              :name="s.title"
              :description="t('forms.screens.mine.sent-on', { when: dateTime(s.submittedAt), reference: s.reference })"
            >
              <StatusBadge
                v-if="s.progress"
                :tone="formsStageTone(s.progress.kind)"
                :label="s.progress.status"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
