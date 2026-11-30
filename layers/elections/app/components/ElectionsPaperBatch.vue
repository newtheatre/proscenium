<!-- Entering paper ballots (EL-28, B8): one paper at a time, marked as on the ballot paper or set
     aside as spoilt, then the batch goes in the box together, shuffled by the server. -->
<script setup lang="ts">
import type { DeskContest, PaperContest } from '../../shared/views'

const props = defineProps<{ contest: DeskContest & { paper: PaperContest }, left: number }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ entered: [] }>()

const { t } = useT()
const toast = useToast()
const { send, refusal } = useElectionsAct()
const kind = computed(() => ballotKind(props.contest.paper))
const papers = ref<{ choices: string[], spoilt: boolean }[]>([])
const current = ref<string[]>([])
const busy = ref(false)
watch(open, (now) => {
  if (now) {
    papers.value = []
    current.value = []
  }
})

const nameOf = (id: string) => id === 'ron' ? t('elections.ballot.ron-short') : props.contest.paper.candidates.find(c => c.id === id)?.ballotName ?? t(`elections.ballot.answers.${id}`)
const full = computed(() => papers.value.length >= props.left)
function add(spoilt: boolean) {
  papers.value = [...papers.value, { choices: spoilt ? [] : current.value, spoilt }]
  current.value = []
}
const describe = (p: { choices: string[], spoilt: boolean }) => p.spoilt ? t('elections.desk.spoilt') : p.choices.length ? p.choices.map(nameOf).join(', ') : t('elections.desk.blank')

async function submit() {
  busy.value = true
  const done = await send(`/api/elections/contests/${encodeURIComponent(props.contest.id)}/papers`, { papers: papers.value })
  busy.value = false
  if (!done) return
  toast.add({ title: t('elections.desk.papers-entered', { count: papers.value.length }), color: 'success' })
  open.value = false
  emit('entered')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('elections.desk.batch-title', { title: contest.title })"
    :description="t('elections.desk.batch-help', { left })"
  >
    <template #body>
      <div class="space-y-4">
        <RefusalNotice :refusal="refusal" />
        <template v-if="!full">
          <ElectionsRankedChoice
            v-if="kind === 'ranked'"
            v-model="current"
            :contest="contest.paper"
          />
          <ElectionsMarksChoice
            v-else-if="kind === 'marks'"
            v-model="current"
            :contest="contest.paper"
          />
          <ElectionsMotionChoice
            v-else
            v-model="current"
            :contest="contest.paper"
          />
          <div class="flex flex-wrap gap-2">
            <UButton
              icon="i-lucide-plus"
              :label="t('elections.desk.add-paper')"
              @click="add(false)"
            />
            <UButton
              color="neutral"
              variant="outline"
              :label="t('elections.desk.add-spoilt')"
              @click="add(true)"
            />
          </div>
        </template>
        <RecordList v-if="papers.length">
          <RecordListItem
            v-for="(paper, i) in papers"
            :key="i"
            :name="t('elections.desk.paper-n', { n: i + 1 })"
            :description="describe(paper)"
          >
            <template #trailing>
              <IconButton
                icon="i-lucide-x"
                :label="t('elections.desk.remove-paper', { n: i + 1 })"
                @click="papers = papers.filter((_, j) => j !== i)"
              />
            </template>
          </RecordListItem>
        </RecordList>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          :label="t('elections.desk.batch-cancel')"
          @click="open = false"
        />
        <UButton
          :disabled="!papers.length"
          :loading="busy"
          :label="t('elections.desk.batch-submit', { count: papers.length })"
          @click="submit"
        />
      </div>
    </template>
  </UModal>
</template>
