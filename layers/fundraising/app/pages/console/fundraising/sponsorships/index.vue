<!-- Sponsorships (C11, FR-30, FR-31): current ones first, each with its sponsor, level, what it
     covers, what the sponsor gives, its term and benefits delivered of due. Overdue benefits show above.
     Searched by sponsor, level or what it covers. -->
<script setup lang="ts">
import type { SponsorshipLine } from '../../../../composables/useSponsorshipText'

const { t } = useT()
const text = useSponsorshipText()
const { data, status, error, refresh } = await useAPI<{ sponsorships: SponsorshipLine[], canManage: boolean }>('/api/fundraising/sponsorships', { key: 'fundraising:sponsorships' })
const { search, searching, clearSearch, matches } = useFundraisingSearch()
const editing = ref<null | undefined>(undefined)
const DONE = ['ended', 'lapsed', 'withdrawn']
const shown = computed(() => (data.value?.sponsorships ?? []).filter(s => matches(s.sponsorName, s.level, s.coversName)))
const current = computed(() => shown.value.filter(s => !DONE.includes(s.state)))
const past = computed(() => shown.value.filter(s => DONE.includes(s.state)))
const overdue = computed(() => (data.value?.sponsorships ?? []).reduce((n, s) => n + s.overdue, 0))
const describe = (s: SponsorshipLine) => [s.level, text.covers(s), text.gives(s), text.term(s), s.benefits ? text.benefits(s) : null].filter(Boolean).join(' · ')
const opened = (id: string) => navigateTo(`/console/fundraising/sponsorships/${id}`)
</script>

<template>
  <PageFrame :title="t('fundraising.navigation.sponsorships.label')">
    <template #primary>
      <SearchToggle
        v-if="data?.sponsorships.length"
        v-model="search"
        v-model:open="searching"
        :label="t('fundraising.sponsorships.search')"
      />
      <UButton
        v-if="data?.canManage"
        icon="i-lucide-plus"
        :label="t('fundraising.sponsorship.new')"
        :ui="{ label: searching ? 'max-sm:sr-only' : '' }"
        @click="editing = null"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.sponsorships.length"
        icon="i-lucide-handshake"
        :title="t('fundraising.sponsorships.empty')"
        :description="t('fundraising.sponsorships.empty-help')"
      />
      <NoMatches
        v-else-if="!shown.length"
        :title="t('fundraising.sponsorships.no-match', { search: search.trim() })"
        @clear="clearSearch"
      />
      <div
        v-else
        class="space-y-6"
      >
        <UAlert
          v-if="overdue"
          color="warning"
          variant="subtle"
          icon="i-lucide-clock-alert"
          :title="t('fundraising.sponsorships.overdue', { count: overdue })"
        />
        <RecordList
          v-if="current.length"
          :label="t('fundraising.navigation.sponsorships.label')"
        >
          <RecordListItem
            v-for="s in current"
            :key="s.id"
            :to="`/console/fundraising/sponsorships/${s.id}`"
            icon="i-lucide-handshake"
            :name="s.sponsorName"
            :description="describe(s)"
          >
            <StatusBadge
              v-if="s.overdue"
              tone="warning"
              :label="t('fundraising.sponsorship.overdue-badge', { count: s.overdue })"
            />
            <StatusBadge
              :tone="text.state(s).tone"
              :label="text.state(s).label"
            />
          </RecordListItem>
        </RecordList>
        <CollapsibleDivider
          :label="t('fundraising.sponsorships.past')"
          :count="past.length"
        >
          <RecordList :label="t('fundraising.sponsorships.past')">
            <RecordListItem
              v-for="s in past"
              :key="s.id"
              :to="`/console/fundraising/sponsorships/${s.id}`"
              icon="i-lucide-archive"
              :name="s.sponsorName"
              :description="describe(s)"
              muted
            >
              <StatusBadge
                :tone="text.state(s).tone"
                :label="text.state(s).label"
              />
            </RecordListItem>
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <FundraisingSponsorshipDialog
      :sponsorship="editing"
      @close="editing = undefined"
      @saved="opened"
    />
  </PageFrame>
</template>
