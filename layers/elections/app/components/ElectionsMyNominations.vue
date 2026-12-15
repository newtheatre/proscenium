<!-- Your nominations (screen 11): each with its state, the reason for a rejection, who was asked to
     support it, and the nominee's own acts: accept or decline, a photo, ask for support, withdraw. -->
<script setup lang="ts">
import type { MyNomination } from '../../shared/views'

defineProps<{ nominations: MyNomination[] }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useT()
const { nominationStatus, supportersLine } = useElectionWords()
const { accept, decline, withdraw, mayWithdraw, refusal } = useMyNominations(async () => emit('changed'))
const asking = ref<MyNomination | null>(null)
const askOpen = computed({ get: () => !!asking.value, set: (v) => {
  if (!v) asking.value = null
} })
const describe = (n: MyNomination) => [n.election, t('elections.mine.on-paper-as', { name: n.ballotName }), n.rejectionReason ? t('elections.nominations.reason', { reason: n.rejectionReason }) : null, supportersLine(n.supporters)].filter(Boolean).join(' · ')
const href = (n: MyNomination) => `/elections/${encodeURIComponent(n.electionId)}`
</script>

<template>
  <PageSection
    :title="t('elections.mine.nominations')"
    :description="t('elections.mine.nominations-help')"
  >
    <RefusalNotice :refusal="refusal" />
    <RecordList
      :label="t('elections.mine.nominations')"
      flush
    >
      <RecordListItem
        v-for="n in nominations"
        :key="n.id"
        :to="href(n)"
        :name="n.contest"
        :description="describe(n)"
      >
        <StatusBadge v-bind="nominationStatus(n.state)" />
        <template
          v-if="mayWithdraw(n) || n.state === 'awaiting-acceptance' || n.state === 'awaiting-support'"
          #below
        >
          <div class="flex flex-wrap items-center gap-2">
            <ElectionsNominationPhoto
              v-if="mayWithdraw(n) || n.state === 'awaiting-acceptance'"
              :nomination="n"
              @changed="emit('changed')"
            />
            <template v-if="n.state === 'awaiting-acceptance'">
              <UButton
                :label="t('elections.mine.accept')"
                :aria-label="t('elections.mine.accept-for', { contest: n.contest })"
                size="sm"
                loading-auto
                @click="accept(n)"
              />
              <UButton
                :label="t('elections.mine.decline')"
                :aria-label="t('elections.mine.decline-for', { contest: n.contest })"
                color="neutral"
                variant="outline"
                size="sm"
                loading-auto
                @click="decline(n)"
              />
            </template>
            <UButton
              v-if="n.state === 'awaiting-support'"
              :label="t('elections.support.ask')"
              :aria-label="t('elections.support.ask-for', { contest: n.contest })"
              size="sm"
              @click="asking = n"
            />
            <UButton
              v-if="mayWithdraw(n)"
              :label="t('elections.mine.withdraw')"
              :aria-label="t('elections.mine.withdraw-for', { contest: n.contest })"
              color="neutral"
              variant="outline"
              size="sm"
              loading-auto
              @click="withdraw(n)"
            />
          </div>
        </template>
      </RecordListItem>
    </RecordList>
    <ElectionsAskSupportDialog
      v-if="asking"
      v-model:open="askOpen"
      :nomination="asking"
      @asked="emit('changed')"
    />
  </PageSection>
</template>
