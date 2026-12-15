<!-- One report in the feedback queue (GV-11): the words, who sent it, where from, what had just failed,
     where it went and who handled it, with the moves it may make in its menu. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { FeedbackRow } from '../../server/feedback'

defineProps<{ report: FeedbackRow, items: DropdownMenuItem[], muted?: boolean }>()
const { t } = useT()
const { dateTime } = useDates()
const TONES = { new: 'info', acknowledged: 'warning', forwarded: 'warning', done: 'success', dismissed: 'neutral' } as const
const line = (r: FeedbackRow) => [t(`governance.feedback-kinds.${r.kind}`), r.reporter, r.pagePath, dateTime(r.createdAt)].join(' · ')
</script>

<template>
  <RecordListItem
    :icon="report.kind === 'bug' ? 'i-lucide-bug' : 'i-lucide-lightbulb'"
    :name="report.body"
    :description="line(report)"
    :muted="muted"
    align="start"
  >
    <StatusBadge
      :tone="TONES[report.state]"
      :label="t(`governance.feedback-states.${report.state}`)"
    />
    <RowActions
      v-if="items.length"
      :items="items"
      :label="t('governance.feedback-queue.actions-for', { when: dateTime(report.createdAt) })"
    />
    <template #below>
      <dl class="grid gap-x-4 gap-y-1 text-sm text-muted sm:grid-cols-[auto_1fr]">
        <template v-if="report.recentFailures.length">
          <dt>{{ t('governance.feedback-queue.failures') }}</dt>
          <dd>
            <ul>
              <li
                v-for="(f, i) in report.recentFailures"
                :key="i"
              >
                {{ f.method }} {{ f.path }} {{ f.status }}
              </li>
            </ul>
          </dd>
        </template>
        <template v-if="report.forwardedRef">
          <dt>{{ t('governance.feedback-queue.forwarded-to') }}</dt>
          <dd>
            <ULink
              :to="report.forwardedRef"
              target="_blank"
            >
              {{ report.forwardedRef }}
            </ULink>
          </dd>
        </template>
        <template v-if="report.triageNote">
          <dt>{{ t('governance.feedback-queue.note') }}</dt>
          <dd>{{ report.triageNote }}</dd>
        </template>
        <template v-if="report.handledBy">
          <dt>{{ t('governance.feedback-queue.handled-by') }}</dt>
          <dd>{{ report.handledBy }}</dd>
        </template>
        <template v-if="report.userAgent">
          <dt>{{ t('governance.feedback-queue.browser') }}</dt>
          <dd class="break-all">
            {{ report.userAgent }}
          </dd>
        </template>
      </dl>
    </template>
  </RecordListItem>
</template>
