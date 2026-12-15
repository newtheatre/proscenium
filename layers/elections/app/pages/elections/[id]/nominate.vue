<!-- Nominate someone (screen 4, EL-12): a seat contest, the nominee chosen by name from those who may
     vote, and the name for the ballot paper; the nominee is asked to accept and stands only if they do (N3). -->
<script setup lang="ts">
import { nominateInput } from '../../../../server/input'

const { t } = useT()
const { viewer } = useViewer()
const { send, refusal } = useElectionsAct()
const nominateForm = useFormRef('nominateForm')
const state = reactive({ contestId: undefined as string | undefined, accountId: undefined as string | undefined, ballotName: '' })
const { data, status, error, refresh, back, contests, trail } = await useSeatContests(state)
const route = useRoute()
const nominees = computed(() => `/api/elections/${encodeURIComponent(String(route.params.id))}/nominees`)
const done = ref(false)

// The ballot name starts as the person's own, until changed.
function picked(person: { name: string | null } | undefined) {
  if (person?.name && !state.ballotName) state.ballotName = person.name
}
async function nominate() {
  const body = { accountId: state.accountId, ballotName: state.ballotName }
  if (await send(`/api/elections/contests/${encodeURIComponent(state.contestId!)}/nominate`, body, { form: nominateForm.value })) done.value = true
}
function another() {
  Object.assign(state, { accountId: undefined, ballotName: '' })
  done.value = false
}
</script>

<template>
  <PageFrame
    :title="t('elections.nominate.title')"
    :description="t('elections.nominate.help')"
    :trail="trail"
    width="reading"
  >
    <ElectionsSignInFirst
      v-if="!viewer.signedIn"
      :why="t('elections.nominate.sign-in')"
    />
    <DataBoundary
      v-else
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <PageSection
        v-if="done"
        :title="t('elections.nominate.done-title')"
        :description="t('elections.nominate.done')"
      >
        <div class="flex flex-wrap gap-2">
          <UButton
            :label="t('elections.nominate.another')"
            @click="another"
          />
          <UButton
            :to="back"
            color="neutral"
            variant="outline"
            :label="t('elections.stand.back')"
          />
        </div>
      </PageSection>
      <EmptyState
        v-else-if="data?.election.state !== 'nominations' || !contests.length"
        icon="i-lucide-hand"
        :title="t('elections.stand.closed')"
        :action="{ label: t('elections.stand.back'), to: back }"
      />
      <UForm
        v-else
        ref="nominateForm"
        :schema="nominateInput"
        :state="state"
        :validate="() => needs({ contestId: state.contestId })"
        class="space-y-6"
        novalidate
        @submit="nominate"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="contestId"
          :label="t('elections.stand.contest')"
          required
        >
          <USelect
            v-model="state.contestId"
            :items="contests"
            :placeholder="t('elections.stand.choose')"
          />
        </UFormField>
        <UFormField
          name="accountId"
          :label="t('elections.nominate.person')"
          :help="t('elections.nominate.person-help')"
          required
        >
          <PersonPicker
            v-model="state.accountId"
            :endpoint="nominees"
            :placeholder="t('elections.nominate.person-placeholder')"
            @picked="picked"
          />
        </UFormField>
        <UFormField
          name="ballotName"
          :label="t('elections.stand.ballot-name')"
          :help="t('elections.nominate.ballot-name-help')"
          required
        >
          <UInput v-model="state.ballotName" />
        </UFormField>
        <UButton
          type="submit"
          icon="i-lucide-send"
          loading-auto
          :label="t('elections.nominate.submit')"
        />
      </UForm>
    </DataBoundary>
  </PageFrame>
</template>
