<!-- Declaration (C10): who declared and where they live, what it covers and the wording they agreed to,
     the scan of a paper form (FR-24), the gifts it covers, and what replaced it or it replaced. Never
     edited: ended, or replaced by a new one. -->
<script setup lang="ts">
import type { Detail } from '../../../../../components/FundraisingDetailList.vue'
import type { DonationLine } from '../../../../../composables/useDonationText'

interface Declaration {
  id: string
  title: string | null
  firstName: string
  lastName: string
  house: string
  postcode: string | null
  overseas: number
  address: string | null
  kind: 'single' | 'enduring'
  madeOn: string
  coversFrom: string
  method: string
  version: number
  endsOn: string | null
  endReason: string | null
  account: string | null
  email: string | null
  recordedBy: string | null
  supersedesId: string | null
  supersededById: string | null
  scan: { name: string | null, state: string, url: string | null } | null
  gifts: DonationLine[]
  canManage: boolean
}

const { t } = useT()
const { dayLong } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<{ declaration: Declaration, offer: GiftAidOffer | null }>(() => `/api/fundraising/declarations/${id.value}`, { key: `fundraising:declaration:${id.value}` })
const d = computed(() => data.value?.declaration)
const name = computed(() => d.value ? [d.value.title, d.value.firstName, d.value.lastName].filter(Boolean).join(' ') : '')
const inForce = computed(() => !!d.value && !d.value.endsOn)
const ending = ref(false)
const replacing = ref(false)
const facts = computed<Detail[]>(() => {
  const x = d.value
  if (!x) return []
  return [
    { label: t('fundraising.declaration.donor'), value: x.account ?? x.email ?? t('fundraising.declaration.no-contact') },
    { label: t('fundraising.gift-aid.house'), value: x.house },
    { label: t('fundraising.gift-aid.postcode-label'), value: x.overseas ? t('fundraising.declaration.overseas') : x.postcode ?? '' },
    { label: t('fundraising.declaration.covers-from'), value: x.kind === 'single' ? t('fundraising.declaration.kinds.single') : dayLong(x.coversFrom) },
    { label: t('fundraising.declaration.method'), value: t(`fundraising.declaration.methods.${x.method}`) + (x.recordedBy ? ` (${x.recordedBy})` : '') },
    { label: t('fundraising.declaration.wording'), value: t('fundraising.declaration.version', { number: x.version }), to: `/policies/gift-aid/versions/${x.version}` },
    ...(x.scan ? [{ label: t('fundraising.declaration.scan'), value: x.scan.name ?? t('fundraising.declaration.scan-open'), to: x.scan.url ?? undefined, external: true }] : []),
    ...(x.endReason ? [{ label: t('fundraising.declaration.reason'), value: t(`fundraising.declaration.reasons.${x.endReason}`) }] : []),
  ]
})
</script>

<template>
  <PageFrame
    :title="name || t('fundraising.navigation.gift-aid.label')"
    :trail="[{ label: t('fundraising.navigation.gift-aid.label'), to: '/console/fundraising/gift-aid/declarations' }]"
    width="reading"
  >
    <template
      v-if="d?.canManage && inForce"
      #primary
    >
      <UButton
        v-if="d.kind === 'enduring' && data?.offer"
        icon="i-lucide-file-pen"
        color="neutral"
        variant="outline"
        :label="t('fundraising.declaration.supersede')"
        @click="replacing = true"
      />
      <RowActions
        v-if="d.kind === 'enduring' && data?.offer"
        :items="[{ label: t('fundraising.declaration.end'), icon: 'i-lucide-circle-stop', onSelect: () => { ending = true } }]"
        :label="t('fundraising.declaration.more')"
        size="md"
        variant="outline"
      />
      <UButton
        v-else
        icon="i-lucide-circle-stop"
        color="neutral"
        variant="outline"
        :label="t('fundraising.declaration.end')"
        @click="ending = true"
      />
    </template>
    <template
      v-if="d"
      #status
    >
      <StatusBadge
        :tone="inForce ? 'success' : 'neutral'"
        :label="inForce ? t('fundraising.declaration.in-force') : t('fundraising.declaration.ended-on', { date: dayLong(d.endsOn!) })"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="d"
        class="space-y-6"
      >
        <FactStrip
          :facts="[
            { label: t('fundraising.declaration.kind'), value: t(`fundraising.declaration.kinds.${d.kind}`), strong: false },
            { label: t('fundraising.declaration.made-on'), value: dayLong(d.madeOn), strong: false },
            { label: t('fundraising.declaration.gifts'), value: String(d.gifts.length) },
          ]"
        />
        <PageSection :title="t('fundraising.declaration.details')">
          <FundraisingDetailList :details="facts" />
          <div class="mt-4 flex flex-wrap gap-4">
            <ULink
              v-if="d.supersedesId"
              :to="`/console/fundraising/gift-aid/declarations/${d.supersedesId}`"
              class="text-primary"
            >
              {{ t('fundraising.declaration.replaces') }}
            </ULink>
            <ULink
              v-if="d.supersededById"
              :to="`/console/fundraising/gift-aid/declarations/${d.supersededById}`"
              class="text-primary"
            >
              {{ t('fundraising.declaration.replaced-by') }}
            </ULink>
          </div>
        </PageSection>
        <PageSection :title="t('fundraising.declaration.gifts')">
          <p
            v-if="!d.gifts.length"
            class="text-muted"
          >
            {{ t('fundraising.declaration.no-gifts') }}
          </p>
          <FundraisingDonationList
            v-else
            :donations="d.gifts"
            :label="t('fundraising.declaration.gifts')"
          />
        </PageSection>
      </div>
    </DataBoundary>
    <template v-if="d?.canManage && inForce">
      <FundraisingDeclarationEndDialog
        v-model:open="ending"
        :declaration-id="d.id"
        :single="d.kind === 'single'"
        @ended="refresh()"
      />
      <FundraisingDeclarationFormDialog
        v-if="data?.offer"
        v-model:open="replacing"
        :offer="data.offer"
        :supersedes="d.id"
        @saved="next => navigateTo(`/console/fundraising/gift-aid/declarations/${next}`)"
      />
    </template>
  </PageFrame>
</template>
