<!-- Find a time (S7, AV-11 to AV-13): choose groups or people, dates, hours, a length and rooms; see the best
     times and a grid of how many are free; choose a slot to see who is where, and who must come. -->
<script setup lang="ts">
import { SLOTS_MAX } from '../../../../shared/find'
import { minutesOf } from '../../../../shared/levels'
import type { MeetingRow } from '../../../composables/useMeetings'
import type { PollRow } from '../../../composables/usePolls'

const { t } = useT()
const dates = useDates()
const f = await useFindATime()
const { options, choices, found, refusal, searching, shown, picked } = f
// The menu's one entry for asking when people are free: someone who may only send requests is sent there.
if ((options.error.value as { statusCode?: number } | null)?.statusCode === 403) await navigateTo('/members/find-a-time/requests', { replace: true })
const words = usePollWords()
const sent = await useAPI<{ polls: PollRow[] }>('/api/availability/polls/sent', { key: 'availability:polls-sent' })
const sending = ref(false)
const meetings = await useAPI<{ meetings: MeetingRow[] }>('/api/availability/meetings/arranged', { key: 'availability:meetings-arranged' })
const mwords = useMeetingWords()
const arranging = ref<{ date: string, start: number, end: number } | null>(null)
async function arranged(meetingId: string) {
  arranging.value = null
  await navigateTo(`/members/availability/meetings/${meetingId}`)
}
const chosen = ref<{ date: string, start: number, end: number } | null>(null)
const hours = computed(() => ({ start: minutesOf(choices.hoursFrom), end: minutesOf(choices.hoursTo) }))

function choose(slot: { date: string, start: number, end: number }) {
  chosen.value = slot
}
async function find() {
  chosen.value = null
  if (picked.value.some(p => p.end - p.start !== choices.length)) picked.value = []
  await f.search()
}
async function sentPoll(id: string) {
  sending.value = false
  picked.value = []
  await navigateTo(`/members/find-a-time/${id}`)
}
const pollLine = (p: PollRow) => t('availability.poll.sent-line', { answered: p.answered, asked: p.asked, due: words.due(p.answersBy) })
</script>

<template>
  <PageFrame
    :title="t('availability.find.title')"
    :description="t('availability.find.description')"
    width="full"
  >
    <template #primary>
      <UButton
        v-if="options.data.value?.requests"
        to="/members/find-a-time/requests"
        icon="i-lucide-send"
        color="neutral"
        variant="outline"
        :label="t('availability.sent.title')"
      />
    </template>
    <DataBoundary
      :data="options.data.value"
      :status="options.status.value"
      :error="options.error.value"
      @retry="options.refresh()"
    >
      <template #default="{ data: o }">
        <EmptyState
          v-if="!o.groups.length"
          icon="i-lucide-users"
          :title="t('availability.sent.no-groups')"
          :description="t('availability.sent.no-groups-help')"
        />
        <div
          v-else
          class="grid gap-6 lg:grid-cols-[20rem_1fr]"
        >
          <AvailabilityFindForm
            v-model="choices"
            :options="o"
            :refusal="refusal"
            :searching="searching"
            @find="find"
          />

          <div class="min-w-0 space-y-6">
            <template v-if="!found">
              <EmptyState
                icon="i-lucide-calendar-search"
                :title="t('availability.find.start')"
                :description="t('availability.find.start-help')"
              />
              <PageSection
                v-if="meetings.data.value?.meetings.length"
                :title="t('availability.meeting.mine')"
              >
                <RecordList flush>
                  <RecordListItem
                    v-for="m in meetings.data.value.meetings"
                    :key="m.id"
                    :to="`/members/availability/meetings/${m.id}`"
                    icon="i-lucide-calendar-days"
                    :name="m.title"
                    :description="t('availability.meeting.arranged-line', { when: mwords.when(m), going: m.going, invited: m.invited })"
                    :muted="m.state === 'cancelled'"
                  />
                </RecordList>
              </PageSection>
              <PageSection
                v-if="sent.data.value?.polls.length"
                :title="t('availability.poll.mine')"
              >
                <RecordList flush>
                  <RecordListItem
                    v-for="p in sent.data.value.polls"
                    :key="p.id"
                    :to="`/members/find-a-time/${p.id}`"
                    icon="i-lucide-vote"
                    :name="p.title"
                    :description="pollLine(p)"
                    :muted="!p.open"
                  >
                    <StatusBadge
                      :tone="words.stateTone(p.state)"
                      :label="words.state(p)"
                    />
                  </RecordListItem>
                </RecordList>
              </PageSection>
            </template>
            <template v-else>
              <AvailabilityFindPicked
                v-if="picked.length"
                :find="f"
                @send="sending = true"
              />
              <p
                v-if="found.hidden"
                class="text-sm text-muted"
              >
                {{ t('availability.find.hidden', { count: found.hidden }) }}
              </p>
              <AvailabilityUnder18Notes
                :late="[]"
                :one-to-one="found.under18.oneToOne"
              />
              <PageSection
                :title="t('availability.find.best')"
                :description="t('availability.find.best-help')"
              >
                <EmptyState
                  v-if="!found.best.length"
                  icon="i-lucide-calendar-x"
                  :title="t('availability.find.no-best')"
                  :description="t('availability.find.no-best-help')"
                />
                <RecordList
                  v-else
                  flush
                >
                  <RecordListItem
                    v-for="s in found.best"
                    :key="`${s.date}-${s.start}`"
                    icon="i-lucide-clock"
                    :name="`${dates.dayNamed(s.date)}, ${f.when(s)}`"
                    :description="t('availability.find.best-line', { free: s.free, total: found.people.length, maybe: s.maybe, unknown: s.unknown })"
                  >
                    <template #trailing>
                      <span
                        v-if="f.lateAt(s).length"
                        role="img"
                        :aria-label="t('availability.under-18.slot')"
                        :title="t('availability.under-18.slot')"
                      ><UIcon
                        name="i-lucide-triangle-alert"
                        class="size-5 text-warning"
                      /></span>
                      <UButton
                        :label="t('availability.find.who')"
                        color="neutral"
                        variant="ghost"
                        @click="choose(s)"
                      />
                      <UButton
                        :label="f.isPicked(s) ? t('availability.poll.picked-one') : t('availability.poll.pick')"
                        :icon="f.isPicked(s) ? 'i-lucide-check' : 'i-lucide-plus'"
                        :aria-pressed="f.isPicked(s)"
                        :disabled="!f.isPicked(s) && picked.length >= SLOTS_MAX"
                        color="neutral"
                        variant="outline"
                        @click="f.pick(s)"
                      />
                    </template>
                  </RecordListItem>
                </RecordList>
              </PageSection>
              <div class="space-y-2">
                <div class="flex flex-wrap items-center gap-2">
                  <IconButton
                    icon="i-lucide-chevron-left"
                    :label="t('availability.mine.earlier')"
                    :disabled="f.first.value === 0"
                    @click="f.move(-1)"
                  />
                  <IconButton
                    icon="i-lucide-chevron-right"
                    :label="t('availability.mine.later')"
                    :disabled="f.first.value + shown.length >= found.dates.length"
                    @click="f.move(1)"
                  />
                  <h2
                    class="text-lg font-semibold"
                    aria-live="polite"
                  >
                    {{ shown.length ? dates.range(shown[0]!, shown.at(-1)!) : '' }}
                  </h2>
                </div>
                <AvailabilityFindGrid
                  :dates="shown"
                  :step="found.step"
                  :hours="hours"
                  :total="found.people.length"
                  :counts="f.counts"
                  :must-fails="f.mustFails"
                  :taken="f.takenAt"
                  :chosen="chosen"
                  @choose="choose"
                />
                <p class="text-sm text-muted">
                  {{ t('availability.find.key') }}
                </p>
              </div>
              <PageSection
                :title="t('availability.find.people')"
                :description="t('availability.find.people-help')"
              >
                <ul class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  <li
                    v-for="p in found.people"
                    :key="p.id"
                  >
                    <UCheckbox
                      :model-value="choices.must.includes(p.id)"
                      :label="p.name || t('availability.sent.former')"
                      @update:model-value="f.toggleMust(p.id)"
                    />
                  </li>
                </ul>
              </PageSection>
            </template>
          </div>
        </div>
      </template>
    </DataBoundary>
    <AvailabilityFindSlotPanel
      v-model:chosen="chosen"
      :find="f"
      :can-arrange="!!options.data.value?.arrange"
      @arrange="s => arranging = s"
    />
    <USlideover
      :open="!!arranging"
      :title="t('availability.meeting.arrange')"
      :description="t('availability.meeting.arrange-help')"
      @update:open="v => { if (!v) arranging = null }"
    >
      <template #body>
        <AvailabilityMeetingForm
          v-if="arranging"
          :start="arranging"
          :today="options.data.value?.today ?? ''"
          :step="found?.step ?? 30"
          :people="{ findId: null, groupIds: choices.groupIds, accountIds: choices.accountIds }"
          @saved="arranged"
        />
      </template>
    </USlideover>
    <UModal
      v-model:open="sending"
      :title="t('availability.poll.send')"
      :description="t('availability.poll.send-help')"
    >
      <template #body>
        <AvailabilityPollForm
          :choices="choices"
          :slots="picked"
          :today="options.data.value?.today ?? ''"
          @sent="sentPoll"
        />
      </template>
    </UModal>
  </PageFrame>
</template>
