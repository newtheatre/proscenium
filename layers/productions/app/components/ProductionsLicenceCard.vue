<!-- One licence on the Rights tab (S4): the work and its holder, its state, the next step, and once granted its
     terms, warnings, the billing line as the public page shows it, fees, materials and the return. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { SECURED_STATES } from '../../shared/rights'
import type { LicenceMove, LicenceRow, LicenceState } from '../../shared/rights'

interface Fact { label: string, value: string | number }
const props = defineProps<{ productionId: string, licence: LicenceRow, canManage: boolean, today: string }>()
const emit = defineEmits<{ edit: [], move: [to: LicenceMove], changed: [] }>()
const { t } = useT()
const { day } = useDates()
const { money } = useMoneyText()
const l = computed(() => props.licence)
const TONE: Record<LicenceState, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = {
  'to-apply': 'warning', 'applied': 'info', 'granted': 'success', 'refused': 'danger', 'withdrawn': 'neutral', 'not-needed': 'success', 'held-by-company': 'success',
}
const NEXT: Partial<Record<LicenceState, LicenceMove>> = { 'to-apply': 'apply', 'applied': 'grant', 'refused': 'apply' }
const next = computed(() => NEXT[l.value.state])
const secured = computed(() => (SECURED_STATES as readonly string[]).includes(l.value.state))
const MOVES_FROM: Record<LicenceMove, LicenceState[]> = {
  'apply': ['to-apply', 'refused'], 'grant': ['to-apply', 'applied'], 'refuse': ['applied'],
  'withdraw': ['to-apply', 'applied', 'granted', 'refused', 'held-by-company'], 'not-needed': ['to-apply'],
}
const actions = computed<DropdownMenuItem[][]>(() => [
  [{ label: t('productions.licences.edit-short'), icon: 'i-lucide-pencil', onSelect: () => emit('edit') }],
  (['apply', 'grant', 'refuse', 'not-needed'] as LicenceMove[]).filter(m => MOVES_FROM[m].includes(l.value.state))
    .map(m => ({ label: t(`productions.licences.move.${m}`), onSelect: () => emit('move', m) })),
  MOVES_FROM.withdraw.includes(l.value.state) ? [{ label: t('productions.licences.move.withdraw'), icon: 'i-lucide-ban', color: 'error' as const, onSelect: () => emit('move', 'withdraw') }] : [],
].filter(g => g.length))

const fee = computed(() => {
  const x = l.value
  if (x.feeBasis === 'none') return t('productions.licences.basis.none')
  if (x.flatMinor != null && (x.feeBasis === 'flat' || x.feeBasis === 'per-performance')) return t(`productions.licences.fee-text.${x.feeBasis}`, { amount: money(x.flatMinor, x.currency) })
  const percent = x.royaltyBp == null ? '' : `${x.royaltyBp / 100}%`
  return t(`productions.licences.fee-text.${x.feeBasis}`, { percent, minimum: x.minimumMinor == null ? '' : money(x.minimumMinor, x.currency) })
})
const facts = computed<Fact[]>(() => {
  const x = l.value
  const all: (Fact | null)[] = [
    x.reference ? { label: t('productions.licences.reference'), value: x.reference } : null,
    x.performancesLicensed ? { label: t('productions.licences.performances'), value: x.performancesLicensed } : null,
    x.licensedFrom || x.licensedTo ? { label: t('productions.licences.dates'), value: [x.licensedFrom, x.licensedTo].map(d => d ? day(d) : '…').join(' to ') } : null,
    x.capacityLimit ? { label: t('productions.licences.capacity'), value: x.capacityLimit } : null,
    { label: t('productions.licences.recording-label'), value: t(`productions.licences.recording.${x.recording}`) },
    { label: t('productions.licences.fee'), value: fee.value },
    x.returnDueOn ? { label: t('productions.licences.return-due'), value: x.returnSentOn ? t('productions.licences.return-sent', { date: day(x.returnSentOn) }) : day(x.returnDueOn) } : null,
  ]
  return all.filter((f): f is Fact => !!f)
})
const subtitle = computed(() => [l.value.authors, l.value.rightsHolderName, t(`productions.licences.kinds.${l.value.kind}`)].filter(Boolean).join(' · '))
</script>

<template>
  <UCard :ui="{ body: 'space-y-4' }">
    <div class="flex items-start gap-3">
      <div class="min-w-0 flex-1">
        <p class="font-medium text-highlighted">
          {{ l.workTitle }}
        </p>
        <p class="text-sm text-muted">
          {{ subtitle }}
        </p>
      </div>
      <StatusBadge
        :tone="TONE[l.state]"
        :label="t(`productions.licences.states.${l.state}`)"
      />
      <RowActions
        v-if="canManage"
        :items="actions"
        :label="t('productions.licences.actions', { title: l.workTitle })"
      />
    </div>
    <p
      v-if="l.state === 'not-needed' && l.notNeededReason"
      class="text-sm text-muted"
    >
      {{ t(`productions.licences.reasons.${l.notNeededReason}`) }}
    </p>
    <FactStrip
      v-if="l.state === 'granted'"
      :facts="facts"
    />
    <UAlert
      v-for="w in l.warnings"
      :key="w.code"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      :title="t(`productions.licences.warnings.${w.code}`, w)"
    />
    <p
      v-if="l.restrictions && l.state === 'granted'"
      class="text-sm whitespace-pre-line"
    >
      {{ l.restrictions }}
    </p>
    <div
      v-if="l.billingWording"
      class="rounded-md border border-default p-3 text-sm"
    >
      <p class="text-xs text-muted">
        {{ secured ? t('productions.licences.on-public-page') : t('productions.licences.shown-once-secured') }}
      </p>
      <p class="mt-1">
        {{ l.billingWording }}
      </p>
    </div>
    <template v-if="l.state === 'granted'">
      <ProductionsLicenceFees
        :production-id="productionId"
        :licence="l"
        :can-manage="canManage"
        :today="today"
        @changed="emit('changed')"
      />
      <ProductionsLicenceMaterials
        :production-id="productionId"
        :licence="l"
        :can-manage="canManage"
        :today="today"
        @changed="emit('changed')"
      />
      <ProductionsLicenceReturn
        :production-id="productionId"
        :licence="l"
        :can-manage="canManage"
        @changed="emit('changed')"
      />
    </template>
    <div
      v-if="canManage && next"
      class="flex"
    >
      <UButton
        :label="t(`productions.licences.next.${next}`)"
        variant="outline"
        @click="emit('move', next)"
      />
    </div>
  </UCard>
</template>
