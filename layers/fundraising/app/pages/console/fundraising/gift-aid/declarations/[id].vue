<!-- Declaration (C10): who declared and where they live, what it covers and the wording they agreed to,
     the scan of a paper form (FR-24), the gifts it covers, and what replaced it or it replaced. Never
     edited: ended, or replaced by a new one. -->
<script setup lang="ts">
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
const facts = computed(() => d.value
  ? [
      [t('fundraising.declaration.donor'), d.value.account ?? d.value.email ?? t('fundraising.declaration.no-contact')],
      [t('fundraising.gift-aid.house'), d.value.house],
      [t('fundraising.gift-aid.postcode-label'), d.value.overseas ? t('fundraising.declaration.overseas') : d.value.postcode ?? ''],
      [t('fundraising.declaration.covers-from'), d.value.kind === 'single' ? t('fundraising.declaration.kinds.single') : dayLong(d.value.coversFrom)],
      [t('fundraising.declaration.method'), t(`fundraising.declaration.methods.${d.value.method}`) + (d.value.recordedBy ? ` (${d.value.recordedBy})` : '')],
    ]
  : [])
</script>

<template>
  <PageFrame
    :title="name || t('fundraising.navigation.gift-aid.label')"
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
      <UButton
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
          <dl class="grid gap-x-6 gap-y-3 sm:grid-cols-[12rem_1fr]">
            <template
              v-for="[label, value] in facts"
              :key="label"
            >
              <dt class="text-muted">
                {{ label }}
              </dt>
              <dd>{{ value }}</dd>
            </template>
            <dt class="text-muted">
              {{ t('fundraising.declaration.wording') }}
            </dt>
            <dd>
              <ULink
                :to="`/policies/gift-aid/versions/${d.version}`"
                class="text-primary"
              >
                {{ t('fundraising.declaration.version', { number: d.version }) }}
              </ULink>
            </dd>
            <template v-if="d.scan">
              <dt class="text-muted">
                {{ t('fundraising.declaration.scan') }}
              </dt>
              <dd>
                <ULink
                  v-if="d.scan.url"
                  :to="d.scan.url"
                  target="_blank"
                  class="text-primary"
                >
                  {{ d.scan.name ?? t('fundraising.declaration.scan-open') }}
                </ULink>
                <span v-else>{{ d.scan.name }}</span>
              </dd>
            </template>
            <template v-if="d.endReason">
              <dt class="text-muted">
                {{ t('fundraising.declaration.reason') }}
              </dt>
              <dd>{{ t(`fundraising.declaration.reasons.${d.endReason}`) }}</dd>
            </template>
          </dl>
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
