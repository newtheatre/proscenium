<!-- A claim, for its claimant (BC-19 to BC-24), on the members' area or, for a company's claim against a
     funding award, on My account (BC-39). While a draft or sent back, items are added with a receipt
     photographed for each, or a reason; the claimant declares it true and submits it. Once submitted it
     is fixed: each item shows what was approved and why less, and the log says who did what. A claim
     nobody has decided can be withdrawn. A member chooses how they are paid among the theatre's routes;
     a company's claim charges the award's line and is paid to the company. -->
<script setup lang="ts">
import type { ClaimItem, PayRoute } from '../composables/useClaim'

interface OfferedLine { id: string, name: string, budgetId: string, budgetName: string, currency: string }
interface Category { id: string, name: string, description: string }

const props = defineProps<{ side: 'members' | 'account', choices: { lines: OfferedLine[], categories: Category[], taxCodes?: { code: string, label: string, rateBp: number }[], routes?: { offered: PayRoute[], preset: PayRoute } } | null }>()

const { t } = useT()
const { day } = useDates()
const text = useBudgetText()
const { id, data, status, error, refresh, act, title } = await useClaim()
const award = computed(() => data.value?.award ?? null)
const lines = computed<OfferedLine[]>(() => award.value
  ? [{ id: award.value.lineId, name: award.value.lineName, budgetId: award.value.budgetId, budgetName: award.value.budgetName, currency: data.value!.claim.currency }]
  : props.choices?.lines ?? [])
const trail = computed(() => props.side === 'members'
  ? [{ label: t('budgets.navigation.expenses.label'), to: '/members/expenses' }]
  : [{ label: t('core.account.title'), to: '/account' }, { label: t('budgets.navigation.funding.label'), to: '/account/funding' }, ...(award.value ? [{ label: award.value.title, to: `/account/funding/${award.value.id}` }] : [])])

const editable = computed(() => !!data.value && data.value.mine && ['draft', 'returned'].includes(data.value.claim.state))
const withdrawable = computed(() => !!data.value && data.value.mine && ['draft', 'submitted', 'returned'].includes(data.value.claim.state))
const sentBack = computed(() => data.value?.claim.state === 'returned' ? [...data.value.events].reverse().find(e => e.action === 'returned')?.note ?? null : null)
const declared = ref(false)
const editing = ref<ClaimItem | null>(null)
const itemOpen = ref(false)
function openItem(item: ClaimItem | null) {
  editing.value = item
  itemOpen.value = true
}
// A claim just started from Expenses opens straight on its first item.
const route = useRoute()
onMounted(() => {
  if (route.query.add === 'item' && editable.value) openItem(null)
})
const { problems, removeItem, setRoute, rename, withdraw, submit } = useClaimantActions(id, data, refresh, act)
const renaming = ref(false)
const routeItems = computed(() => (props.choices?.routes?.offered ?? []).map(r => ({ value: r, label: t(`budgets.settings.claims.routes.options.${r}`) })))
const declaredCheck = () => declared.value ? [] : [{ name: 'declared', message: t('budgets.screens.claims.declare-needed') }]

function describe(i: ClaimItem) {
  return [i.description, i.supplier, day(i.spentOn), i.lineName ? `${i.budgetName}: ${i.lineName}` : t('budgets.screens.claims.no-line'), i.noReceiptReason ? t('budgets.screens.claims.no-receipt-because', { reason: i.noReceiptReason }) : null].filter(Boolean).join(' · ')
}
function decided(i: ClaimItem) {
  if (i.approvedMinor === null || !data.value) return null
  const amount = text.money(i.approvedMinor, data.value.claim.currency)
  return i.partReason ? t('budgets.screens.claims.approved-part', { amount, reason: i.partReason }) : t('budgets.screens.claims.approved-amount', { amount })
}
const actions = computed(() => [
  ...(editable.value && data.value?.items.length ? [{ label: t('budgets.screens.claims.item-add'), icon: 'i-lucide-plus', onSelect: () => openItem(null) }] : []),
])
const menu = computed(() => [
  ...(editable.value ? [{ label: t('budgets.screens.rename.action'), icon: 'i-lucide-pencil', onSelect: () => { renaming.value = true } }] : []),
  ...(withdrawable.value ? [{ label: t('budgets.screens.claims.withdraw'), icon: 'i-lucide-x', onSelect: withdraw }] : []),
])
</script>

<template>
  <PageFrame
    :title="title"
    :trail="trail"
  >
    <template #primary>
      <PageActions
        :actions="actions"
        :menu="menu"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="data"
        class="space-y-6"
      >
        <div class="flex flex-wrap items-center gap-3">
          <StatusBadge v-bind="text.claimState(data.claim.state)" />
          <span class="text-lg font-semibold">{{ text.money(data.claim.totalMinor, data.claim.currency) }}</span>
          <span
            v-if="data.claim.approvedMinor !== null"
            class="text-muted"
          >{{ t('budgets.screens.claims.approved-amount', { amount: text.money(data.claim.approvedMinor, data.claim.currency) }) }}</span>
        </div>
        <UAlert
          v-if="sentBack"
          color="warning"
          variant="subtle"
          icon="i-lucide-message-square"
          :title="t('budgets.screens.claims.sent-back')"
          :description="sentBack"
        />
        <PageSection :title="t('budgets.screens.claims.items')">
          <EmptyState
            v-if="!data.items.length"
            icon="i-lucide-receipt"
            :title="t('budgets.screens.claims.no-items')"
            :description="t('budgets.screens.claims.no-items-help')"
            :action="editable ? { label: t('budgets.screens.claims.item-add'), icon: 'i-lucide-plus', onClick: () => openItem(null) } : undefined"
          />
          <RecordList
            v-else
            :label="t('budgets.screens.claims.items')"
            flush
          >
            <RecordListItem
              v-for="i in data.items"
              :key="i.id"
              icon="i-lucide-shopping-bag"
              :name="text.money(i.amountMinor, data.claim.currency)"
              :description="describe(i)"
            >
              <template #below>
                <p
                  v-if="decided(i)"
                  class="text-sm"
                >
                  {{ decided(i) }}
                </p>
                <p
                  v-if="problems[i.id]"
                  class="text-sm text-error"
                  role="alert"
                >
                  {{ problems[i.id] }}
                </p>
                <BudgetsClaimReceipts
                  :claim-id="data.claim.id"
                  :item="i"
                  :editable="editable"
                  @changed="refresh()"
                />
              </template>
              <RowActions
                v-if="editable"
                :items="[{ label: t('budgets.screens.claims.item-edit'), icon: 'i-lucide-pencil', onSelect: () => openItem(i) }, { label: t('budgets.screens.claims.item-remove'), icon: 'i-lucide-trash-2', onSelect: () => removeItem(i) }]"
                :label="t('budgets.screens.claims.item-actions', { item: i.description })"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
        <PageSection
          v-if="data.mine && !award"
          :title="t('budgets.screens.claims.route')"
        >
          <div class="space-y-3">
            <UFormField
              v-if="editable && routeItems.length > 1"
              :label="t('budgets.screens.claims.route-label')"
            >
              <USelect
                :model-value="data.claim.payRoute"
                :items="routeItems"
                class="sm:w-72"
                @update:model-value="setRoute($event as PayRoute)"
              />
            </UFormField>
            <p
              v-else
              class="text-sm"
            >
              {{ t(`budgets.settings.claims.routes.options.${data.claim.payRoute}`) }}
            </p>
            <p
              v-if="data.claim.payRoute === 'bank-transfer'"
              class="text-sm text-muted"
            >
              {{ t('budgets.screens.claims.route-bank') }}
              <ULink
                to="/account/bank-details"
                class="underline"
              >
                {{ t('budgets.screens.claims.route-bank-link') }}
              </ULink>
            </p>
          </div>
        </PageSection>
        <PageSection
          v-if="editable && data.items.length"
          :title="t('budgets.screens.claims.declare-title')"
        >
          <UForm
            :state="{ declared }"
            :validate="declaredCheck"
            class="space-y-4"
            novalidate
            @submit="submit"
          >
            <UFormField name="declared">
              <UCheckbox
                v-model="declared"
                :label="t('budgets.screens.claims.declare')"
              />
            </UFormField>
            <UButton
              type="submit"
              icon="i-lucide-send"
              :label="t('budgets.screens.claims.submit')"
            />
          </UForm>
        </PageSection>
        <PageSection
          v-if="data.events.length"
          :title="t('budgets.screens.claims.log')"
        >
          <BudgetsClaimLog
            :events="data.events"
            :currency="data.claim.currency"
          />
        </PageSection>
      </div>
    </DataBoundary>
    <BudgetsClaimItemDialog
      v-if="data"
      v-model:open="itemOpen"
      :claim-id="data.claim.id"
      :item="editing"
      :lines="lines"
      :categories="choices?.categories ?? []"
      :tax-codes="choices?.taxCodes ?? []"
      :fixed-line="!!award"
      :currency="data.claim.currency"
      @saved="refresh()"
    />
    <BudgetsRenameDialog
      v-if="data"
      v-model:open="renaming"
      :name="data.claim.title"
      :label="t('budgets.screens.claims.title')"
      :save-name="rename"
    />
  </PageFrame>
</template>
