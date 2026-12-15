<!-- Answer a request (screen 5, EL-13): the person asked sees who stands, for what, and the
     manifesto, and confirms or declines; only they can (N4). -->
<script setup lang="ts">
import type { SupportRequest } from '../../../../shared/views'

const { t } = useT()
const toast = useToast()
const route = useRoute()
const { viewer } = useViewer()
const { send, refusal } = useElectionsAct()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<SupportRequest>(() => `/api/elections/supporters/${encodeURIComponent(id.value)}`, { key: `elections:request:${id.value}`, immediate: viewer.value.signedIn })
const trail = computed(() => data.value ? [{ label: data.value.election, to: `/elections/${encodeURIComponent(data.value.electionId)}` }] : [])
const asked = computed(() => data.value ? t(`elections.support.asks-${data.value.kind}`, { name: data.value.ballotName, contest: data.value.contest, election: data.value.election }) : '')

async function answer(accept: boolean) {
  const done = await send<{ state: string, nomination: string }>(`/api/elections/supporters/${encodeURIComponent(id.value)}/answer`, { answer: accept ? 'accept' : 'decline' })
  if (!done) return
  toast.add({ title: t(accept ? 'elections.support.confirmed-toast' : 'elections.support.declined-toast'), color: 'success' })
  await refresh()
}
</script>

<template>
  <PageFrame
    :title="t('elections.support.title')"
    :trail="trail"
    width="reading"
  >
    <ElectionsSignInFirst
      v-if="!viewer.signedIn"
      :why="t('elections.support.sign-in')"
    />
    <DataBoundary
      v-else
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="data"
        class="space-y-6"
      >
        <PageSection
          :title="asked"
          :description="t('elections.support.help')"
        >
          <RefusalNotice :refusal="refusal" />
          <div
            v-if="data.open"
            class="flex flex-wrap gap-2"
          >
            <UButton
              icon="i-lucide-check"
              loading-auto
              :label="t(`elections.support.confirm-${data.kind}`)"
              @click="answer(true)"
            />
            <UButton
              color="neutral"
              variant="outline"
              loading-auto
              :label="t('elections.support.decline')"
              @click="answer(false)"
            />
          </div>
          <p
            v-else
            class="text-sm text-muted"
          >
            {{ t(`elections.support.closed.${data.state}`) }}
          </p>
        </PageSection>
        <PageSection
          v-if="data.manifesto"
          :title="t('elections.stand.manifesto')"
        >
          <p class="whitespace-pre-line text-sm">
            {{ data.manifesto }}
          </p>
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
