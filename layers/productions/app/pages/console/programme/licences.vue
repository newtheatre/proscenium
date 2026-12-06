<!-- Licences (S7): every licence across productions, those needing action first, filtered by state or by
     a royalty return still to send. Each opens its production's Rights tab. -->
<script setup lang="ts">
import { LICENCE_STATES } from '../../../../shared/rights'
import type { LicenceListRow, LicenceState } from '../../../../shared/rights'

const { t } = useT()
const { day } = useDates()
const route = useRoute()
const router = useRouter()
// The filters live in the address, so a link, Back and a reload keep them.
const state = computed<LicenceState | 'all'>({
  get: () => (LICENCE_STATES as readonly string[]).includes(String(route.query.state)) ? route.query.state as LicenceState : 'all',
  set: v => router.replace({ query: { ...route.query, state: v === 'all' ? undefined : v } }),
})
const returnDue = computed({
  get: () => route.query.return === '1',
  set: v => router.replace({ query: { ...route.query, return: v ? '1' : undefined } }),
})
const { data, status, error, refresh } = await useAPI<{ licences: LicenceListRow[] }>('/api/productions/licences', {
  key: 'productions:licences',
  query: computed(() => ({ ...(state.value === 'all' ? {} : { state: state.value }), ...(returnDue.value ? { returnDue: '1' } : {}) })),
})
const states = computed(() => [{ value: 'all', label: t('productions.licences.all-states') }, ...LICENCE_STATES.map(value => ({ value, label: t(`productions.licences.states.${value}`) }))])
const describe = (l: LicenceListRow) => [
  l.productionTitle,
  l.rightsHolderName,
  l.returnDueOn && !l.returnSentOn ? t('productions.licences.return-due-on', { date: day(l.returnDueOn) }) : null,
].filter(Boolean).join(' · ')
</script>

<template>
  <PageFrame
    :title="t('productions.navigation.licences.label')"
    :description="t('productions.licences.list-help')"
  >
    <div class="mb-4 flex flex-wrap items-center gap-4">
      <USelect
        v-model="state"
        :items="states"
        class="w-56"
        :aria-label="t('productions.licences.state-filter')"
      />
      <UCheckbox
        v-model="returnDue"
        :label="t('productions.licences.return-outstanding')"
      />
    </div>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.licences.length"
        icon="i-lucide-scroll-text"
        :title="t('productions.licences.none-match')"
      />
      <RecordList
        v-else
        :label="t('productions.navigation.licences.label')"
      >
        <RecordListItem
          v-for="l in data.licences"
          :key="l.id"
          icon="i-lucide-scroll-text"
          :name="l.workTitle"
          :description="describe(l)"
          :to="`/console/programme/productions/${l.productionId}?tab=productions.rights`"
        >
          <StatusBadge
            :tone="licenceTone(l.state)"
            :label="t(`productions.licences.states.${l.state}`)"
          />
        </RecordListItem>
      </RecordList>
    </DataBoundary>
  </PageFrame>
</template>
