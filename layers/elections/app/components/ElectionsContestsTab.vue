<!-- Contests (screen 14a): what is on the ballot paper. A manager adds, changes and withdraws them
     until voting opens; a draft's contest is deleted rather than withdrawn. -->
<script setup lang="ts">
import type { ContestView, ElectionConsole } from '../../shared/views'

const props = defineProps<{ detail: ElectionConsole }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useT()
const toast = useToast()
const { confirm } = useConfirm()
const { methodLabel } = useElectionWords()
const { send, refusal } = useElectionsAct()
const editing = ref<ContestView | null>(null)
const formOpen = ref(false)
const BEFORE_VOTING = ['draft', 'scheduled', 'nominations', 'candidates']
const changeable = computed(() => props.detail.mayManage && BEFORE_VOTING.includes(props.detail.election.state))
const draft = computed(() => props.detail.election.state === 'draft')

function describe(c: ContestView): string {
  if (c.kind === 'motion') return [t('elections.contest-kinds.motion'), t(`elections.thresholds.${c.threshold ?? 'majority'}`), c.voting === 'show-of-hands' ? t('elections.contests.show-of-hands') : null].filter(Boolean).join(' · ')
  return [c.subject?.label, t('elections.contests.seats', { count: c.seats }), methodLabel(c.method), c.includeRon ? t('elections.contests.ron') : null].filter(Boolean).join(' · ')
}
function edit(c: ContestView | null) {
  editing.value = c
  formOpen.value = true
}
async function withdraw(c: ContestView) {
  const verb = draft.value ? t('elections.contests.delete') : t('elections.contests.withdraw')
  if (!await confirm({ verb, thing: c.title, consequence: t(draft.value ? 'elections.contests.delete-consequence' : 'elections.contests.withdraw-consequence') })) return
  if (!await send(`/api/elections/contests/${encodeURIComponent(c.id)}/withdraw`)) return
  toast.add({ title: t(draft.value ? 'elections.contests.deleted' : 'elections.contests.withdrawn-done', { title: c.title }), color: 'success' })
  emit('changed')
}
const menu = (c: ContestView) => changeable.value && c.withdrawnAt === null
  ? [{ label: t('elections.contests.edit'), icon: 'i-lucide-pencil', onSelect: () => edit(c) }, { label: draft.value ? t('elections.contests.delete') : t('elections.contests.withdraw'), icon: 'i-lucide-circle-minus', color: 'error' as const, onSelect: () => withdraw(c) }]
  : []
</script>

<template>
  <PageSection
    :title="t('elections.overview.tabs.contests')"
    :description="t('elections.contests.help')"
  >
    <template
      v-if="changeable"
      #actions
    >
      <UButton
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
        :label="t('elections.contests.add')"
        @click="edit(null)"
      />
    </template>
    <RefusalNotice :refusal="refusal" />
    <RecordList
      v-if="detail.contests.length"
      :label="t('elections.overview.tabs.contests')"
      flush
    >
      <RecordListItem
        v-for="c in detail.contests"
        :key="c.id"
        :name="c.title"
        :description="describe(c)"
        :muted="c.withdrawnAt !== null"
      >
        <StatusBadge
          v-if="c.withdrawnAt !== null"
          tone="neutral"
          :label="t('elections.contests.withdrawn')"
        />
        <template #trailing>
          <RowActions
            :label="t('elections.contests.actions-for', { title: c.title })"
            :items="menu(c)"
          />
        </template>
      </RecordListItem>
    </RecordList>
    <EmptyState
      v-else
      icon="i-lucide-list-checks"
      :title="t('elections.contests.none')"
      :description="changeable ? t('elections.contests.none-help') : undefined"
    />
    <ElectionsContestForm
      v-model:open="formOpen"
      :election-id="detail.election.id"
      :contest="editing"
      @saved="emit('changed')"
    />
  </PageSection>
</template>
