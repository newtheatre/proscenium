<!-- The benefits checklist (FR-31, S1): what the sponsorship owes the sponsor, soonest due first, each
     ticked when delivered. One past its day undelivered is marked overdue. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Benefit, Sponsorship } from '../composables/useSponsorshipText'

const props = defineProps<{ sponsorship: Sponsorship, benefits: Benefit[], canManage: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const { day, toLocal } = useDates()
const today = () => toLocal(Date.now()).slice(0, 10) // not-policy: the date part of a local date and time
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { offer } = useUndo()
const editing = ref<Benefit | null | undefined>(undefined)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const open = computed(() => props.canManage && !['withdrawn', 'lapsed'].includes(props.sponsorship.state))
const standing = computed(() => ['agreed', 'active', 'ended'].includes(props.sponsorship.state))
const overdue = (b: Benefit) => standing.value && !b.deliveredAt && !!b.dueOn && b.dueOn < today()
const base = computed(() => `/api/fundraising/sponsorships/${props.sponsorship.id}/benefits`)

async function change(run: () => Promise<unknown>, undo?: () => Promise<unknown>) {
  refusal.value = null
  try {
    await run()
    if (undo) offer(t('fundraising.benefit.removed'), () => undo().then(() => emit('changed')))
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const tick = (b: Benefit, delivered: boolean) => change(() => $api(`${base.value}/${b.id}` as string, { method: 'PATCH', body: { delivered } }))
// Only an undelivered benefit is removed, so adding it back as it was undoes the removal.
const remove = (b: Benefit) => change(() => $api(`${base.value}/${b.id}` as string, { method: 'DELETE', body: {} }), () => $api(base.value as string, {
  method: 'POST', headers: { 'idempotency-key': crypto.randomUUID() }, body: { kindTermId: b.kindTermId, detail: b.detail, quantity: b.quantity, dueOn: b.dueOn },
}))
const menu = (b: Benefit): DropdownMenuItem[][] => [
  [{ label: t('fundraising.benefit.edit'), icon: 'i-lucide-pencil', onSelect: () => { editing.value = b } }],
  ...(b.deliveredAt ? [] : [[{ label: t('fundraising.benefit.remove'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => { void remove(b) } }]]),
]
const describe = (b: Benefit) => [
  b.quantity > 1 ? t('fundraising.benefit.quantity-of', { count: b.quantity }) : null,
  b.detail,
  b.deliveredAt ? t('fundraising.benefit.delivered-by', { name: b.deliveredByName ?? t('fundraising.sponsorship.none') }) : b.dueOn ? t('fundraising.benefit.due', { date: day(b.dueOn) }) : null,
].filter(Boolean).join(' · ')
</script>

<template>
  <div class="space-y-4">
    <RefusalNotice :refusal="refusal" />
    <div
      v-if="open"
      class="flex justify-end"
    >
      <UButton
        icon="i-lucide-plus"
        variant="outline"
        :label="t('fundraising.benefit.new')"
        @click="editing = null"
      />
    </div>
    <EmptyState
      v-if="!benefits.length"
      icon="i-lucide-gift"
      :title="t('fundraising.benefit.empty')"
      :description="t('fundraising.benefit.empty-help')"
    />
    <RecordList
      v-else
      :label="t('fundraising.sponsorship.benefits')"
    >
      <RecordListItem
        v-for="b in benefits"
        :key="b.id"
        :name="b.kind"
        :description="describe(b)"
        :muted="!!b.deliveredAt"
      >
        <template #leading>
          <UCheckbox
            :model-value="!!b.deliveredAt"
            :disabled="!open"
            :aria-label="t('fundraising.benefit.delivered', { kind: b.kind })"
            @update:model-value="(v) => tick(b, !!v)"
          />
        </template>
        <StatusBadge
          v-if="overdue(b)"
          tone="warning"
          :label="t('fundraising.benefit.overdue')"
        />
        <RowActions
          v-if="open"
          :items="menu(b)"
          :label="t('fundraising.benefit.actions', { kind: b.kind })"
        />
      </RecordListItem>
    </RecordList>
    <FundraisingBenefitDialog
      :sponsorship-id="sponsorship.id"
      :benefit="editing"
      @close="editing = undefined"
      @saved="emit('changed')"
    />
  </div>
</template>
