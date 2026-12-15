<!-- One award: who holds it, when and what for, the citation and the committee's decision.
     Correcting changes its wording, date and where it is listed; revoking takes it back with a
     reason, which leaves the roll and stops its ticket price. -->
<script setup lang="ts">
const route = useRoute()
const id = computed(() => String(route.params.id))
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { day, dateTime } = useDates()
const awardDate = useAwardDate()
const toast = useToast()
const { offer } = useUndo()
const { data, status, error, refresh } = await useAPI<{ award: AwardRecord, canUpdate: boolean, canRevoke: boolean }>(() => `/api/awards/awards/${id.value}`, { key: `awards:award:${id.value}` })
const a = computed(() => data.value?.award)

const facts = computed(() => {
  const x = a.value
  if (!x) return []
  return [
    ...(x.accountId ? [{ label: t('awards.screens.award.holder'), value: x.recipientName, to: `/console/people/${x.accountId}` }] : []),
    { label: t('awards.screens.award.type'), value: x.typeName },
    { label: t('awards.screens.award.awarded-on'), value: awardDate(x) },
    ...(x.awardedFor ? [{ label: t('awards.screens.award.awarded-for'), value: x.awardedFor }] : []),
    ...(x.productionTitle ? [{ label: t('awards.screens.award.production'), value: x.productionTitle }] : []),
    { label: t('awards.screens.award.listed'), value: x.state === 'revoked' ? t('awards.screens.award.listed-revoked') : t(`awards.screens.visibility.${x.visibility}`) },
    { label: t('awards.screens.award.source'), value: t(`awards.screens.sources.${x.source}`) },
  ]
})
// The nomination an award came from, as forms names it, for those who may read its responses.
const responseId = computed(() => a.value?.responseId ?? null)
const { data: nomination } = await useAsyncData(`awards:nomination:${id.value}`, async () => {
  if (!responseId.value) return null
  const found = await $api<{ records: { title: string, to: string | null }[] }>('/api/core/records', { query: { type: 'forms.response', ids: responseId.value } }).catch(() => ({ records: [] }))
  return found.records[0] ?? null
}, { watch: [responseId] })
const decision = computed(() => [a.value?.decidedOn ? day(a.value.decidedOn) : null, a.value?.decisionNote].filter(Boolean).join(' · '))
const reload = () => Promise.all([refresh(), refreshNuxtData(['awards:list', 'awards:types'])])

// An award left off the roll for a holder who has not signed in: staff may list it for them.
async function listForHolder() {
  try {
    const was = a.value!.visibility
    const set = (visibility: AwardVisibility) => $api(`/api/awards/awards/${id.value}` as string, { method: 'PATCH', body: { visibility } })
    await set(a.value!.typeDefaultVisibility)
    offer(t('awards.screens.award.listed-toast'), async () => (await set(was), await reload()))
    await reload()
  }
  catch (e) {
    const r = toRefusal(e)
    toast.add({ title: r.reason, description: r.remedy, color: 'error' })
  }
}

const editing = ref(false)
// An award recorded by name alone can be given its account later.
const linking = ref(false)
const revoking = ref(false)
// Neither is the page's primary action: both change the record, and reading it is the common case.
const pageActions = computed(() => a.value?.state !== 'current'
  ? []
  : [
      ...(data.value?.canUpdate ? [{ label: t('awards.screens.award.correct'), icon: 'i-lucide-pencil', lesser: true, onSelect: () => { editing.value = true } }] : []),
      ...(data.value?.canRevoke ? [{ label: t('awards.screens.award.revoke'), icon: 'i-lucide-undo-2', lesser: true, onSelect: () => { revoking.value = true } }] : []),
    ])
</script>

<template>
  <PageFrame
    :title="a?.recipientName ?? t('awards.navigation.awards.label')"
    :trail="[{ label: t('awards.navigation.awards.label'), to: '/console/awards' }]"
  >
    <template
      v-if="a"
      #status
    >
      <StatusBadge
        :tone="a.state === 'current' ? 'success' : 'neutral'"
        :label="t(`awards.screens.award-states.${a.state}`)"
      />
    </template>
    <template
      v-if="a"
      #primary
    >
      <PageActions :actions="pageActions" />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="data && a"
        class="space-y-6"
      >
        <UAlert
          v-if="a.state === 'revoked'"
          color="neutral"
          variant="subtle"
          icon="i-lucide-undo-2"
          :title="t('awards.screens.award.revoked-on', { when: a.revokedAt ? dateTime(a.revokedAt) : '' })"
          :description="a.revokeReason ?? undefined"
        />
        <UAlert
          v-else-if="!a.accountId"
          color="info"
          variant="subtle"
          icon="i-lucide-info"
          :title="t('awards.screens.award.not-linked')"
          :description="t('awards.screens.award.not-linked-help')"
          :actions="data.canUpdate ? [{ label: t('awards.screens.link.title'), color: 'neutral', variant: 'outline', onClick: () => { linking = true } }] : undefined"
        />
        <UAlert
          v-if="a.state === 'current' && a.listingPending"
          color="info"
          variant="subtle"
          icon="i-lucide-award"
          :title="t('awards.screens.award.pending')"
          :description="t('awards.screens.award.pending-help')"
          :actions="data.canUpdate && a.typeDefaultVisibility !== 'hidden' ? [{ label: t('awards.screens.award.list-for-holder'), color: 'neutral', variant: 'outline', onClick: listForHolder }] : undefined"
        />
        <FactStrip :facts="facts" />
        <PageSection :title="t('awards.screens.award.citation')">
          <p
            v-if="a.citation"
            class="whitespace-pre-line"
          >
            {{ a.citation }}
          </p>
          <p
            v-else
            class="text-muted"
          >
            {{ t('awards.screens.award.no-citation') }}
          </p>
        </PageSection>
        <PageSection :title="t('awards.screens.award.decision')">
          <p :class="decision ? '' : 'text-muted'">
            {{ decision || t('awards.screens.award.no-decision') }}
          </p>
          <UButton
            v-if="nomination?.to"
            color="neutral"
            variant="link"
            class="px-0"
            icon="i-lucide-file-text"
            :to="nomination.to"
            :label="t('awards.screens.award.open-nomination', { reference: nomination.title })"
          />
        </PageSection>
      </div>
    </DataBoundary>

    <template v-if="a">
      <AwardsCorrectDialog
        v-model:open="editing"
        :award="a"
        @changed="reload()"
      />
      <AwardsLinkDialog
        v-model:open="linking"
        :award-id="a.id"
        @changed="reload()"
      />
      <AwardsRevokeDialog
        v-model:open="revoking"
        :award="a"
        @changed="reload()"
      />
    </template>
  </PageFrame>
</template>
