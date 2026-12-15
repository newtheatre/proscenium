<!-- K6 A person's training (training-records part 5, "Console"): the Training tab of the console's
     account page. Competencies held, training records, courses part-way through and evidence sent;
     "Award directly" and "Revoke" for those who may. -->
<script setup lang="ts">
const props = defineProps<{ recordId: string }>()
const { t } = useT()
const { day } = useDates()
const id = computed(() => props.recordId)
const { data, status, error, refresh, awarding, revoking, name, mayAward, recordLine, competencyLine, revokeItems } = usePersonTraining(id)
const EVIDENCE_TONE = { submitted: 'info', verified: 'success', rejected: 'danger', withdrawn: 'neutral' } as const
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: p }">
      <div class="space-y-8">
        <PageSection :title="t('training.person.competencies')">
          <RecordList
            v-if="p.competencies.length"
            :label="t('training.person.competencies')"
            flush
          >
            <RecordListItem
              v-for="c in p.competencies"
              :key="c.id"
              icon="i-lucide-badge-check"
              :name="c.title"
              :description="competencyLine(c)"
            />
          </RecordList>
          <p
            v-else
            class="text-sm text-muted"
          >
            {{ t('training.person.no-competencies') }}
          </p>
        </PageSection>

        <PageSection :title="t('training.person.records')">
          <template
            v-if="mayAward"
            #actions
          >
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-award"
              :label="t('training.person.award')"
              @click="awarding = true"
            />
          </template>
          <RecordList
            v-if="p.records.length"
            :label="t('training.person.records')"
            flush
          >
            <RecordListItem
              v-for="r in p.records"
              :key="r.id"
              icon="i-lucide-graduation-cap"
              :name="r.courseTitle"
              :description="recordLine(r)"
            >
              <div class="flex items-center gap-2">
                <TrainingStatusBadge :status="r.standing" />
                <RowActions
                  v-if="r.revoke"
                  :items="revokeItems(r)"
                  :label="t('training.person.actions-for', { course: r.courseTitle })"
                />
              </div>
            </RecordListItem>
          </RecordList>
          <p
            v-else
            class="text-sm text-muted"
          >
            {{ t('training.person.no-records') }}
          </p>
        </PageSection>

        <PageSection
          v-if="p.inProgress.length"
          :title="t('training.person.in-progress')"
        >
          <RecordList
            :label="t('training.person.in-progress')"
          >
            <RecordListItem
              v-for="c in p.inProgress"
              :key="c.courseId"
              icon="i-lucide-list-checks"
              :name="c.title"
            >
              <TrainingStatusBadge
                status="in-progress"
                :done="c.done"
                :of="c.of"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>

        <PageSection
          v-if="p.evidence.length"
          :title="t('training.person.evidence')"
        >
          <RecordList
            :label="t('training.person.evidence')"
          >
            <RecordListItem
              v-for="e in p.evidence"
              :key="e.id"
              :icon="e.kind === 'certificate' ? 'i-lucide-file-badge' : 'i-lucide-file-text'"
              :name="e.course"
              :description="t(`training.evidence-queue.row.${e.kind}`, { course: e.course, day: day(e.createdAt) })"
            >
              <StatusBadge
                :tone="EVIDENCE_TONE[e.state]"
                :label="t(`training.evidence-states.${e.state}`)"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
      </div>
      <TrainingAwardDialog
        v-model:open="awarding"
        :account-id="recordId"
        :name="name"
        :courses="p.awardable"
        @awarded="refresh()"
      />
      <TrainingRevokeDialog
        v-if="revoking"
        :open="!!revoking"
        :record-id="revoking.id"
        :name="name"
        :course="revoking.courseTitle"
        @update:open="(v: boolean) => { if (!v) revoking = null }"
        @revoked="refresh()"
      />
    </template>
  </DataBoundary>
</template>
