<!-- My entries (screen 12, PP-22): each entry the person applied for, its state in plain words and,
     once they have been told, its slots. A proposal sent through a call opens as they sent it, and one
     sent back for changes says so and leads there. An open call is offered at the top. Nothing a
     reviewer or programmer wrote is shown. -->
<script setup lang="ts">
import type { MyEntry, MySlot } from '../../../shared/mine'

interface Sent { responseId: string, progress: { status: string, kind: string, canChange: boolean } | null }

const { t } = useT()
const { dateTime, time } = useDates()
const { data, status, error, refresh } = await useAPI<{ entries: MyEntry[] }>('/api/programme-planning/mine', { key: 'programme-planning:mine' })
// Where each proposal is now, in the call form's own words, from My forms.
const { data: forms } = await useAPI<{ sent: Sent[] }>('/api/forms/mine', { key: 'forms:mine' })
const progress = (e: MyEntry) => e.responseId ? forms.value?.sent.find(s => s.responseId === e.responseId)?.progress ?? null : null
const changes = (e: MyEntry) => e.state === 'candidate' && !!progress(e)?.canChange
const ICONS = { candidate: 'i-lucide-hourglass', accepted: 'i-lucide-circle-check', declined: 'i-lucide-circle-x', withdrawn: 'i-lucide-undo-2' } as const
const slot = (s: MySlot) => t('programme-planning.mine.slot', { starts: dateTime(s.startsAt), ends: time(s.endsAt), space: s.space, venue: s.venue })
const describe = (e: MyEntry) => t('programme-planning.mine.line', { season: e.season, state: changes(e) ? t('programme-planning.mine.state.changes') : t(`programme-planning.mine.state.${e.state}`) })

useSeoMeta({ title: () => t('programme-planning.mine.title') })
</script>

<template>
  <PageFrame
    :title="t('programme-planning.mine.title')"
    :description="t('programme-planning.mine.description')"
    :trail="[{ label: t('core.account.title'), to: '/account' }]"
    width="reading"
  >
    <template #primary>
      <FormsSlotOpen
        slot-id="programme-planning.call"
        :label="t('programme-planning.mine.propose')"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.entries.length"
        icon="i-lucide-clapperboard"
        :title="t('programme-planning.mine.none.title')"
        :description="t('programme-planning.mine.none.description')"
      />
      <div
        v-else
        class="space-y-6"
      >
        <PageSection
          v-for="e in data.entries"
          :key="e.id"
          :title="e.title"
          :description="describe(e)"
        >
          <template
            v-if="e.responseId || e.links.length"
            #actions
          >
            <UButton
              v-for="l in e.links"
              :key="l.to"
              :label="t(l.labelKey)"
              :to="l.to"
              icon="i-lucide-ticket"
            />
            <UButton
              v-if="e.responseId"
              :label="changes(e) ? t('programme-planning.mine.send-changes') : t('programme-planning.mine.see-proposal')"
              :to="`/account/forms/${encodeURIComponent(e.responseId)}?back=/account/entries`"
              :color="changes(e) ? 'primary' : 'neutral'"
              :variant="changes(e) ? 'solid' : 'ghost'"
              :trailing-icon="changes(e) ? undefined : 'i-lucide-arrow-right'"
            />
          </template>
          <RecordList
            v-if="e.slots.length"
            flush
          >
            <RecordListItem
              v-for="(s, i) in e.slots"
              :key="i"
              icon="i-lucide-calendar"
              :name="slot(s)"
            />
          </RecordList>
          <p
            v-else
            class="text-sm text-muted"
          >
            <UIcon
              :name="changes(e) ? 'i-lucide-pencil-line' : ICONS[e.state]"
              class="align-middle"
            />
            {{ changes(e) ? t('programme-planning.mine.next.changes') : t(`programme-planning.mine.next.${e.state}`) }}
          </p>
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
