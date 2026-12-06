<!-- M1 Training (training-records part 5): urgent news first as alerts (lapsed, running out, not
     approved), then the sessions coming up, the courses part-way through with the one thing to do next
     on each, and what the person holds. With nothing at all, the way to the courses. -->
<script setup lang="ts">
import type { MyTraining } from '../../../../server/learner'

const { t } = useT()
const { day, dateTime } = useDates()
const { data, status, error, refresh } = await useAPI<MyTraining>('/api/training/me', { key: 'training:me' })
const nudges = useTrainingNudges(data)
const urgent = computed(() => nudges.value.filter(n => n.group === 'urgent'))
const course = (slug: string) => `/members/training/courses/${encodeURIComponent(slug)}`
const session = (id: string) => `/members/training/sessions/${encodeURIComponent(id)}`
const expiry = (r: MyTraining['records'][number]) => r.expiresAt ? t('training.home.until', { date: day(r.expiresAt) }) : t('training.course.no-expiry')

type Place = MyTraining['places'][number]
const placeLine = (p: Place) => [p.session.title ? p.session.courseTitle : null, dateTime(p.session.startsAt), p.session.spaceName ?? p.session.placeNote].filter(Boolean).join(' · ')

type Going = MyTraining['inProgress'][number]
function goingLine(c: Going): string {
  if (c.quiz) return t('training.home.quiz-again', { quiz: c.quiz.title, when: dateTime(c.quiz.from) })
  const done = c.lesson ? t('training.home.lesson-part', { title: c.lesson.title, done: c.lesson.reached, of: c.lesson.sections }) : t('training.home.steps-part', { done: c.done, of: c.of })
  const place = data.value?.places.find(p => p.session.courseId === c.courseId)
  return place ? [done, t('training.home.next-place', { when: dateTime(place.session.startsAt) })].join(' · ') : done
}
const goingTo = (c: Going) => c.lesson && !c.quiz ? `${course(c.slug)}/steps/${encodeURIComponent(c.lesson.stepId)}` : course(c.slug)
const nothing = (d: MyTraining) => !d.records.length && !d.places.length && !d.inProgress.length && !d.notApproved.length
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageFrame :title="t('training.navigation.home.label')">
        <template #primary>
          <UButton
            to="/members/training/courses"
            icon="i-lucide-graduation-cap"
            :label="t('training.home.all-courses')"
          />
        </template>
        <EmptyState
          v-if="nothing(d)"
          :title="t('training.home.empty.title')"
          :description="t('training.home.empty.description')"
          icon="i-lucide-graduation-cap"
          :action="{ label: t('training.home.empty.action'), to: '/members/training/courses' }"
        />
        <div
          v-else
          class="space-y-8"
        >
          <ul
            v-if="urgent.length"
            class="space-y-3"
            :aria-label="t('training.home.to-do')"
          >
            <li
              v-for="n in urgent"
              :key="n.id"
            >
              <UAlert
                :color="n.tone"
                variant="outline"
                :icon="n.icon"
                :title="n.title"
                :description="n.description"
                :actions="[{ label: n.action.label, to: n.action.to, color: 'neutral', variant: 'outline' }]"
                orientation="horizontal"
              />
            </li>
          </ul>
          <PageSection
            v-if="d.places.length"
            :title="t('training.home.coming-up')"
          >
            <RecordList
              :label="t('training.home.coming-up')"
              flush
            >
              <RecordListItem
                v-for="p in d.places"
                :key="p.id"
                :to="session(p.sessionId)"
                icon="i-lucide-calendar-check"
                :name="p.session.title ?? p.session.courseTitle"
                :description="placeLine(p)"
              >
                <StatusBadge
                  v-if="p.state === 'waiting'"
                  tone="info"
                  :label="t('training.place-states.waiting')"
                />
              </RecordListItem>
            </RecordList>
          </PageSection>
          <PageSection
            v-if="d.inProgress.length"
            :title="t('training.home.going')"
          >
            <RecordList
              :label="t('training.home.going')"
              flush
            >
              <RecordListItem
                v-for="c in d.inProgress"
                :key="c.courseId"
                icon="i-lucide-circle-dot"
                :name="c.title"
                :description="goingLine(c)"
              >
                <UButton
                  color="neutral"
                  variant="outline"
                  :to="goingTo(c)"
                  :label="t('training.home.carry-on-action')"
                  :aria-label="t('training.home.carry-on-named', { course: c.title })"
                />
              </RecordListItem>
            </RecordList>
          </PageSection>
          <PageSection
            v-if="d.records.length"
            :title="t('training.home.held')"
          >
            <template #actions>
              <UButton
                to="/members/training/mine"
                color="neutral"
                variant="ghost"
                trailing-icon="i-lucide-arrow-right"
                :label="t('training.home.all-mine')"
              />
            </template>
            <RecordList
              :label="t('training.home.held')"
              flush
            >
              <RecordListItem
                v-for="r in d.records"
                :key="r.id"
                :to="course(r.slug)"
                icon="i-lucide-award"
                :name="r.courseTitle"
                :description="expiry(r)"
              >
                <TrainingStatusBadge :status="r.myStatus" />
              </RecordListItem>
            </RecordList>
          </PageSection>
        </div>
      </PageFrame>
    </template>
  </DataBoundary>
</template>
