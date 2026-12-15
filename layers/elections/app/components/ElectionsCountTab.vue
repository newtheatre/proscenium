<!-- Count (screen 14d): each contest decided by ballot is counted on its own, stops at a tie for a
     lot, and can be recounted. Declare covers every contest at once, once each has a count (D1). -->
<script setup lang="ts">
import type { ContestView, ElectionConsole } from '../../shared/views'

const props = defineProps<{ detail: ElectionConsole }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useT()
const { methodLabel } = useElectionWords()
const count = useElectionCount(() => props.detail, () => emit('changed'))
const closed = computed(() => props.detail.election.state === 'closed')
const mayRun = computed(() => props.detail.mayRun && closed.value)
const paperOpen = computed(() => mayRun.value && props.detail.election.paperEntryDoneAt === null && props.detail.election.meetingAt !== null)
const { confirm } = useConfirm()
const { send, refusal } = useElectionsAct()
async function finishPaperEntry() {
  if (!await confirm({ verb: t('elections.count.finish-paper'), thing: props.detail.election.title, consequence: t('elections.count.finish-paper-consequence'), tone: 'primary' })) return
  if (await send(`/api/elections/${encodeURIComponent(props.detail.election.id)}/paper-entry`)) emit('changed')
}
// One solid button on the tab, on the step that comes next: paper entry, then each count in turn, then Declare.
const nextCount = computed(() => paperOpen.value ? undefined : count.contests.value.find(c => count.needsCount(c) && !count.countOf(c))?.id)
const runStyle = (c: ContestView) => nextCount.value === c.id ? { color: 'primary' as const, variant: 'solid' as const } : { color: 'neutral' as const, variant: 'outline' as const }
function describe(c: ContestView): string {
  if (c.voting !== 'ballot') return t('elections.count.show-of-hands')
  if (count.unopposed(c)) return t('elections.count.unopposed')
  const counted = count.countOf(c)
  return counted ? t('elections.count.counted-by', { method: methodLabel(c.method) }) : t('elections.count.not-yet')
}
</script>

<template>
  <div class="space-y-4">
    <RefusalNotice :refusal="count.refusal.value ?? refusal" />
    <PageSection
      v-if="paperOpen"
      :title="t('elections.count.paper-entry')"
      :description="t('elections.count.paper-entry-help')"
    >
      <template #actions>
        <UButton
          icon="i-lucide-check"
          :label="t('elections.count.finish-paper')"
          @click="finishPaperEntry"
        />
      </template>
    </PageSection>
    <DataBoundary
      :data="count.data.value"
      :status="count.status.value"
      :error="count.error.value"
      @retry="count.refresh()"
    >
      <div class="space-y-4">
        <PageSection
          v-for="c in count.contests.value"
          :key="c.id"
          :title="c.title"
          :description="describe(c)"
        >
          <template
            v-if="mayRun && count.needsCount(c)"
            #actions
          >
            <UButton
              :icon="count.countOf(c) ? 'i-lucide-refresh-cw' : 'i-lucide-calculator'"
              v-bind="runStyle(c)"
              loading-auto
              :label="count.countOf(c) ? t('elections.count.recount') : t('elections.count.run')"
              @click="count.run(c)"
            />
          </template>
          <div class="space-y-4">
            <ElectionsTiePanel
              v-if="count.ties.value[c.id]"
              :tie="count.ties.value[c.id]!"
              :names="count.namesOf(c)"
              @resolve="(how, chosen) => count.resolve(c, how, chosen)"
            />
            <ElectionsStageTable
              v-if="count.countOf(c)"
              :count="count.countOf(c)!"
              :title="c.title"
            />
          </div>
        </PageSection>
      </div>
    </DataBoundary>
    <div
      v-if="mayRun"
      class="flex flex-wrap items-center justify-end gap-3"
    >
      <p
        v-if="!count.ready.value"
        class="text-sm text-muted"
      >
        {{ t('elections.count.declare-waits') }}
      </p>
      <UButton
        icon="i-lucide-gavel"
        :color="count.ready.value ? 'primary' : 'neutral'"
        :variant="count.ready.value ? 'solid' : 'outline'"
        :disabled="!count.ready.value"
        loading-auto
        :label="t('elections.count.declare')"
        @click="count.declare()"
      />
    </div>
  </div>
</template>
