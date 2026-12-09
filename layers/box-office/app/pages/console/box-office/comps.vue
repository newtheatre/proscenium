<!-- Complimentary tickets (Box office specification, part 6; BO-62, BO-63): what waits for a decision,
     your own requests, and every comp given that you may see, including tickets made free on a
     booking at the desk. Approving issues the tickets at once; nobody decides their own request. -->
<script setup lang="ts">
import PrototypeSwitcher from '../../../components/prototype/PrototypeSwitcher.vue'
import CompsByPerformance from '../../../components/prototype/CompsByPerformance.vue'
import CompsOneList from '../../../components/prototype/CompsOneList.vue'
import CompsQueueDetail from '../../../components/prototype/CompsQueueDetail.vue'

definePageMeta({ layout: 'console' })
// PROTOTYPE: four layouts of this page on ?variant=A..D, A being today's. Spike branch only.
const VARIANTS = [{ key: 'A', name: 'Today: sections' }, { key: 'B', name: 'By performance' }, { key: 'C', name: 'One list' }, { key: 'D', name: 'Queue and detail' }]
const route = useRoute()
const variant = computed(() => (route.query.variant as string | undefined) ?? 'A')
const preset = ref<string>()
function askFor(performanceId?: string) {
  preset.value = performanceId
  asking.value = true
}

const { t } = useT()
const { data, status, error, refresh, yours, closed, busy, act } = await useComps()
const { ticketsFor, allowanceLine, when, seats, how } = useCompWords()

// With box-office.comps.needs-approval off, asking issues the tickets at once.
const direct = computed(() => data.value?.needsApproval === false)
const asking = ref(false)
const showClosed = ref(false)
const describe = (...parts: (string | null)[]) => parts.filter(Boolean).join(' · ')
const capLine = (given: number) => data.value?.cap == null ? null : t('box-office.comps.cap-line', { given, cap: data.value.cap })
const empty = computed(() => !!data.value && !data.value.waiting.length && !yours.value.length && !data.value.given.length && !closed.value.length)
</script>

<template>
  <PageFrame
    :title="t('box-office.navigation.comps.label')"
    :description="direct ? t('box-office.comps.description-direct') : t('box-office.comps.description')"
  >
    <template
      v-if="data?.performances.length"
      #primary
    >
      <UButton
        icon="i-lucide-gift"
        :label="t(`box-office.comps.ask.title${direct ? '-direct' : ''}`)"
        @click="askFor()"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <EmptyState
          v-if="empty"
          :title="t('box-office.comps.empty.title')"
          :description="t(`box-office.comps.ask.empty-description${direct ? '-direct' : ''}`)"
          icon="i-lucide-gift"
        />
        <CompsByPerformance
          v-else-if="variant === 'B'"
          :data="d"
          :yours="yours"
          :closed="closed"
          :busy="busy"
          @act="act"
          @ask="askFor"
        />
        <CompsOneList
          v-else-if="variant === 'C'"
          :data="d"
          :yours="yours"
          :closed="closed"
          :busy="busy"
          @act="act"
        />
        <CompsQueueDetail
          v-else-if="variant === 'D'"
          :data="d"
          :yours="yours"
          :closed="closed"
          :busy="busy"
          @act="act"
        />
        <div
          v-else
          class="space-y-6"
        >
          <PageSection
            v-if="d.waiting.length"
            :title="t('box-office.comps.waiting')"
            :description="t('box-office.comps.waiting-description')"
          >
            <RecordList
              :label="t('box-office.comps.waiting')"
            >
              <RecordListItem
                v-for="r in d.waiting"
                :key="r.id"
                icon="i-lucide-gift"
                :name="ticketsFor(r)"
                :description="describe(when(r), seats(r), r.reason, how(r), allowanceLine(r), capLine(r.givenSoFar ?? 0))"
                align="start"
              >
                <span class="inline-flex flex-wrap gap-2">
                  <UButton
                    size="sm"
                    variant="outline"
                    loading-auto
                    :disabled="busy === r.id"
                    :label="t('box-office.comps.approve.button')"
                    @click="act(r, 'approve')"
                  />
                  <UButton
                    size="sm"
                    variant="outline"
                    color="neutral"
                    loading-auto
                    :disabled="busy === r.id"
                    :label="t('box-office.comps.decline.button')"
                    @click="act(r, 'decline')"
                  />
                </span>
              </RecordListItem>
            </RecordList>
          </PageSection>

          <PageSection
            v-if="yours.length"
            :title="t('box-office.comps.mine')"
            :description="t('box-office.comps.mine-description')"
          >
            <RecordList
              :label="t('box-office.comps.mine')"
            >
              <RecordListItem
                v-for="r in yours"
                :key="r.id"
                icon="i-lucide-hourglass"
                :name="ticketsFor(r)"
                :description="describe(when(r), seats(r), r.reason)"
                align="start"
              >
                <span class="inline-flex flex-wrap items-center gap-2">
                  <StatusBadge
                    :tone="COMP_TONES[r.state]"
                    :label="t(`box-office.comps.state.${r.state}`)"
                  />
                  <UButton
                    v-if="r.state === 'requested'"
                    size="sm"
                    variant="outline"
                    color="neutral"
                    loading-auto
                    :label="t('box-office.comps.withdraw.button')"
                    @click="act(r, 'withdraw')"
                  />
                </span>
              </RecordListItem>
            </RecordList>
          </PageSection>

          <BoxOfficeCompsGiven
            v-if="d.given.length"
            :given="d.given"
            :cap="d.cap"
            :now="d.now"
          />

          <CollapsibleDivider
            v-if="closed.length"
            v-model:open="showClosed"
            :label="t('box-office.comps.closed')"
            :count="closed.length"
          >
            <RecordList :label="t('box-office.comps.closed')">
              <RecordListItem
                v-for="r in closed"
                :key="r.id"
                icon="i-lucide-gift"
                :name="ticketsFor(r)"
                :description="describe(when(r), r.reason, how(r))"
                muted
              >
                <StatusBadge
                  :tone="COMP_TONES[r.state]"
                  :label="t(`box-office.comps.state.${r.state}`)"
                />
              </RecordListItem>
            </RecordList>
          </CollapsibleDivider>
        </div>
      </template>
    </DataBoundary>
    <BoxOfficeCompAskDialog
      v-if="data"
      v-model:open="asking"
      :performances="data.performances"
      :direct="direct"
      :preset="preset"
      @changed="refresh()"
    />
    <PrototypeSwitcher :variants="VARIANTS" />
  </PageFrame>
</template>
