<!-- My entries (screen 12, PP-22): each entry the person applied for, its state in plain words and,
     once they have been told, its slots. Nothing a reviewer or programmer wrote is shown. -->
<script setup lang="ts">
import type { MyEntry, MySlot } from '../../../shared/mine'

const { t } = useT()
const { dateTime, time } = useDates()
const { data, status, error, refresh } = await useAPI<{ entries: MyEntry[] }>('/api/programme-planning/mine', { key: 'programme-planning:mine' })
const ICONS = { candidate: 'i-lucide-hourglass', accepted: 'i-lucide-circle-check', declined: 'i-lucide-circle-x', withdrawn: 'i-lucide-undo-2' } as const
const slot = (s: MySlot) => t('programme-planning.mine.slot', { starts: dateTime(s.startsAt), ends: time(s.endsAt), space: s.space, venue: s.venue })
const describe = (e: MyEntry) => t('programme-planning.mine.line', { season: e.season, state: t(`programme-planning.mine.state.${e.state}`) })

useSeoMeta({ title: () => t('programme-planning.mine.title') })
</script>

<template>
  <PageFrame
    :title="t('programme-planning.mine.title')"
    :description="t('programme-planning.mine.description')"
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
              :name="ICONS[e.state]"
              class="align-middle"
            />
            {{ t(`programme-planning.mine.next.${e.state}`) }}
          </p>
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
