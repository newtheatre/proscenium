<!-- One membership (tab 5, "A membership"): the person, scheme, number and status, its dates and how
     it started, every check made on it, ending it with a note, and correcting its dates (MEM-28).
     Where the fees module is on and the reader may see fees, its fee too, with waiving an unpaid one
     and asking for a refund of a paid one (P7, P9); the section is absent otherwise. -->
<script setup lang="ts">
definePageMeta({ layout: 'console' })

interface Detail {
  membership: { id: string, accountId: string, name: string, schemeId: string, schemeName: string, side: string, lengthRule: string, state: string, status: string, origin: string, lengthName: string | null, startsOn: string | null, endsOn: string | null, endedAt: number | null, endReason: string | null, note: string | null, createdAt: number, responseId: string | null, awaitingApproval: boolean }
  number: string | null
  canChangeDates: boolean
  canEditFields: boolean
  feesOn: boolean
  checks: { verifier: string, outcome: string, reason: string | null, note: string | null, decidedBy: string | null, createdAt: number, listName: string | null, listedAs: string | null, reference: string | null, noun: string | null }[]
}

const route = useRoute()
const id = computed(() => String(route.params.id))
const { t } = useT()
const { $api } = useNuxtApp()
const { day, dateTime } = useDates()
const { data, status, error, refresh } = await useAPI<Detail>(() => `/api/membership/memberships/${id.value}`, { key: `membership:membership:${id.value}` })
const m = computed(() => data.value?.membership)
const TONES: Record<string, 'success' | 'warning' | 'info' | 'neutral'> = { 'current': 'success', 'in-grace': 'warning', 'upcoming': 'info', 'pending': 'info' }

const facts = computed(() => {
  const x = m.value
  if (!x) return []
  return [
    { label: t('membership.membership.holder'), value: x.name, to: `/console/people/${x.accountId}` },
    { label: t('membership.membership.scheme'), value: x.schemeName },
    { label: t('membership.membership.number'), value: data.value?.number ?? '' },
    { label: t('membership.membership.starts'), value: x.startsOn ? day(x.startsOn) : '' },
    { label: t('membership.membership.ends'), value: x.endsOn ? day(x.endsOn) : t('membership.members.no-end') },
    { label: t('membership.membership.origin'), value: t(`membership.membership.origins.${x.origin}`) },
    ...(x.lengthName ? [{ label: t('membership.membership.length'), value: x.lengthName }] : []),
    ...(x.endedAt ? [{ label: t('membership.membership.ended'), value: `${dateTime(x.endedAt)} (${t(`membership.membership.end-reasons.${x.endReason}`)})` }] : []),
  ]
})

// The application form's response, as forms names it, for those who may read responses (MEM-12).
const answers = ref<{ title: string, to: string | null } | null>(null)
watch(() => m.value?.responseId, async (responseId) => {
  answers.value = null
  if (!responseId) return
  const found = await $api<{ records: { title: string, to: string | null }[] }>('/api/core/records', { query: { type: 'forms.response', ids: responseId } }).catch(() => ({ records: [] }))
  answers.value = found.records[0] ?? null
}, { immediate: true })

// The custom fields' own request, shared by key, so a theatre that keeps none sees no empty section.
const { data: fieldSets } = await useAPI<{ sets: unknown[] }>(() => `/api/forms/records/membership.member-fields/${encodeURIComponent(id.value)}`, { key: `forms:record:membership.member-fields:${id.value}`, immediate: !!data.value?.canEditFields })

const ending = ref(false)
const dating = ref(false)
// Neither is the page's primary action: both change the record, and reading it is the common case.
const pageActions = computed(() => [
  ...(data.value?.canChangeDates ? [{ label: t('membership.membership.change-dates'), icon: 'i-lucide-calendar-cog', lesser: true, onSelect: () => { dating.value = true } }] : []),
  { label: t('membership.membership.end'), icon: 'i-lucide-circle-stop', lesser: true, onSelect: () => { ending.value = true } },
])

type Check = Detail['checks'][number]
const OUTCOME_ICONS: Record<string, string> = { 'passed': 'i-lucide-circle-check', 'failed': 'i-lucide-circle-x', 'needs-staff': 'i-lucide-user-round-search' }
const checkLine = (c: Check) => [
  dateTime(c.createdAt),
  t(`membership.screens.verifiers.${c.verifier}`),
  c.listName ? t('membership.membership.from-list', { list: c.listName }) : '',
  c.reference ? t('membership.membership.reference', { noun: c.noun ?? t('membership.membership.reference-noun'), reference: c.reference }) : '',
  c.listedAs ? t('membership.membership.listed-as', { name: c.listedAs }) : '',
  c.decidedBy ? t('membership.membership.by', { name: c.decidedBy }) : '',
  c.note ?? '',
].filter(Boolean).join(' · ')
</script>

<template>
  <PageFrame
    :title="m?.name ?? t('membership.navigation.members.label')"
    :trail="[{ label: t('membership.navigation.members.label'), to: '/console/membership' }]"
  >
    <template
      v-if="m"
      #status
    >
      <StatusBadge
        :tone="TONES[m.status] ?? 'neutral'"
        :label="t(`membership.members.status.${m.status}`)"
      />
    </template>
    <template
      v-if="m && (m.state === 'active' || m.state === 'pending')"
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
        v-if="data && m"
        class="space-y-6"
      >
        <FactStrip :facts="facts" />
        <PageSection
          v-if="data.canEditFields && fieldSets?.sets.length"
          :title="t('membership.membership.fields')"
        >
          <FormsRecordFields
            slot-id="membership.member-fields"
            :subject="m.id"
          />
        </PageSection>
        <PageSection
          v-if="m.responseId"
          :title="t('membership.membership.application')"
          :description="m.awaitingApproval ? t('membership.membership.awaiting-approval') : undefined"
        >
          <UButton
            v-if="answers?.to"
            color="neutral"
            variant="link"
            class="px-0"
            icon="i-lucide-file-text"
            :to="answers.to"
            :label="t('membership.membership.open-answers', { title: answers.title })"
          />
          <p
            v-else
            class="text-sm text-muted"
          >
            {{ t('membership.membership.answers-hidden') }}
          </p>
        </PageSection>
        <PageSection
          v-if="m.note"
          :title="t('membership.membership.note')"
        >
          <p class="whitespace-pre-line">
            {{ m.note }}
          </p>
        </PageSection>
        <MembershipFeeSection
          v-if="data.feesOn"
          :membership-id="m.id"
          :name="m.name"
          @waived="refresh()"
        />
        <PageSection :title="t('membership.membership.checks')">
          <p
            v-if="!data.checks.length"
            class="text-sm text-muted"
          >
            {{ t('membership.membership.no-checks') }}
          </p>
          <RecordList
            v-else
            flush
            :label="t('membership.membership.checks')"
          >
            <RecordListItem
              v-for="(c, i) in data.checks"
              :key="i"
              :icon="OUTCOME_ICONS[c.outcome]"
              :name="t(`membership.membership.outcomes.${c.outcome}`)"
              :description="checkLine(c)"
            />
          </RecordList>
        </PageSection>
      </div>
    </DataBoundary>

    <template v-if="m">
      <MembershipEndModal
        v-model:open="ending"
        :membership-id="m.id"
        :name="m.name"
        @ended="refresh()"
      />
      <MembershipDatesModal
        v-model:open="dating"
        :membership-id="m.id"
        :name="m.name"
        :starts-on="m.startsOn"
        :ends-on="m.endsOn"
        :indefinite="m.lengthRule === 'indefinite'"
        @saved="refresh()"
      />
    </template>
  </PageFrame>
</template>
