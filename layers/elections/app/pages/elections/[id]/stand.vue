<!-- Stand for election (screen 3): choose a seat contest, the name for the ballot paper and, where the
     theatre takes them, a manifesto with a live count of what is left (N1, N2). -->
<script setup lang="ts">
import type { ElectionPage } from '../../../../shared/views'
import { standInput } from '../../../../server/input'

const { t } = useT()
const route = useRoute()
const { viewer } = useViewer()
const { data: settings } = usePublicSettings()
const { send, refusal } = useElectionsAct()
const standForm = useFormRef('standForm')
const id = computed(() => String(route.params.id))
const back = computed(() => `/elections/${encodeURIComponent(id.value)}`)
const { data, status, error, refresh } = await useAPI<ElectionPage>(() => `/api/elections/${encodeURIComponent(id.value)}/candidates`, { key: `elections:page:${id.value}` })
const contests = computed(() => (data.value?.contests ?? []).filter(c => c.kind === 'seats').map(c => ({ value: c.id, label: c.title })))
const longest = computed(() => Number(settings.value?.['elections.nominations.manifesto-length']?.value ?? 0))
const state = reactive({ contestId: undefined as string | undefined, ballotName: viewer.value.name ?? '', manifesto: '' })
watchEffect(() => {
  if (!state.contestId && contests.value.length === 1) state.contestId = contests.value[0]!.value
})
const left = computed(() => longest.value - state.manifesto.length)
const done = ref<'submitted' | 'awaiting-support' | null>(null)
const trail = computed(() => [{ label: data.value?.election.title ?? t('elections.page.title'), to: back.value }])

async function stand() {
  if (state.manifesto.length > longest.value) {
    standForm.value?.setErrors([{ name: 'manifesto', message: t('elections.stand.too-long', { count: longest.value }) }])
    return
  }
  const body = { ballotName: state.ballotName, manifesto: longest.value && state.manifesto.trim() ? state.manifesto : null }
  const made = await send<{ id: string, state: 'submitted' | 'awaiting-support' }>(`/api/elections/contests/${encodeURIComponent(state.contestId!)}/nominations`, body, { form: standForm.value })
  if (made) done.value = made.state
}
</script>

<template>
  <PageFrame
    :title="t('elections.stand.title')"
    :trail="trail"
    width="reading"
  >
    <ElectionsSignInFirst
      v-if="!viewer.signedIn"
      :why="t('elections.stand.sign-in')"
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
        :title="t('elections.stand.done-title')"
        :description="t(`elections.stand.done.${done}`)"
      >
        <div class="flex flex-wrap gap-2">
          <UButton
            to="/account/elections"
            :label="t('elections.stand.see-mine')"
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
        ref="standForm"
        :schema="standInput"
        :state="state"
        :validate="() => needs({ contestId: state.contestId })"
        class="space-y-6"
        novalidate
        @submit="stand"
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
          name="ballotName"
          :label="t('elections.stand.ballot-name')"
          :help="t('elections.stand.ballot-name-help')"
          required
        >
          <UInput
            v-model="state.ballotName"
            autocomplete="name"
          />
        </UFormField>
        <UFormField
          v-if="longest"
          name="manifesto"
          :label="t('elections.stand.manifesto')"
          :help="t('elections.stand.manifesto-help')"
          :hint="left >= 0 ? t('elections.stand.left', { count: left }) : t('elections.stand.over', { count: -left })"
        >
          <UTextarea
            v-model="state.manifesto"
            :rows="10"
            autoresize
            aria-live="off"
          />
          <p
            class="sr-only"
            aria-live="polite"
          >
            {{ left < 0 ? t('elections.stand.over', { count: -left }) : '' }}
          </p>
        </UFormField>
        <UButton
          type="submit"
          icon="i-lucide-send"
          loading-auto
          :label="t('elections.stand.submit')"
        />
      </UForm>
    </DataBoundary>
  </PageFrame>
</template>
