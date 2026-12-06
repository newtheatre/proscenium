<!-- Borrow kit (S12, INV-20): what the theatre lends to members with its first photo, by department. Choosing dates
     shows what is free then; "Add to request" builds a basket, sent from the Request kit panel (S13). -->
<script setup lang="ts">
import type { CatalogueRow } from '../../../utils/catalogue'

const { t } = useT()
const { dates, has, add, remove, lines, countOf, setCount } = useKitBasket()
const { data, status, error, refresh, q, groups } = useCatalogue(dates)
const requesting = ref(false)

function badge(r: CatalogueRow) {
  if (r.available === null) return null
  if (!r.available) return { tone: 'danger' as const, label: t('inventory.borrow.not-free') }
  return { tone: 'success' as const, label: r.items.length > 1 || r.items[0]!.tracking === 'counted' ? t('inventory.borrow.free-count', { count: r.available }) : t('inventory.loan.free') }
}
const describe = (r: CatalogueRow) => [r.category, r.items.length > 1 ? t('inventory.borrow.alike', { count: r.items.length }) : r.items[0]!.tag].join(' · ')
// The request leads once the basket has something in it; on a phone My loans folds into the menu.
const actions = computed(() => [
  ...lines.value.length ? [{ label: t('inventory.borrow.request', { count: lines.value.length }), icon: 'i-lucide-send', onSelect: () => { requesting.value = true } }] : [],
  { label: t('inventory.borrow.my-loans'), icon: 'i-lucide-hand-helping', to: '/members/kit/loans', lesser: true },
])
const aboutDepartment = (g: { guidance: string | null, contact: string | null }) => [g.guidance, g.contact ? t('inventory.borrow.ask', { contact: g.contact }) : null].filter(Boolean).join(' ') || undefined
</script>

<template>
  <PageFrame
    :title="t('inventory.borrow.title')"
    :description="t('inventory.borrow.description')"
  >
    <template #primary>
      <PageActions :actions="actions" />
    </template>
    <div class="space-y-6">
      <div class="flex flex-wrap items-end gap-4">
        <UFormField :label="t('inventory.borrow.dates')">
          <FieldDateRange v-model="dates" />
        </UFormField>
        <UFormField :label="t('inventory.borrow.search')">
          <UInput
            v-model="q"
            icon="i-lucide-search"
          />
        </UFormField>
      </div>
      <DataBoundary
        :data="data"
        :status="status"
        :error="error"
        @retry="refresh()"
      >
        <EmptyState
          v-if="!groups.length"
          icon="i-lucide-package-open"
          :title="t('inventory.borrow.none')"
        />
        <PageSection
          v-for="g in groups"
          :key="g.id"
          :title="g.department"
          :description="aboutDepartment(g)"
        >
          <RecordList
            flush
            :label="g.department"
          >
            <RecordListItem
              v-for="r in g.rows"
              :key="r.key"
              :icon="r.photo ? undefined : 'i-lucide-package'"
              :name="r.name"
              :description="describe(r)"
            >
              <template
                v-if="r.photo"
                #leading
              >
                <img
                  :src="r.photo"
                  alt=""
                  class="size-12 shrink-0 rounded-md border border-default object-cover"
                  loading="lazy"
                >
              </template>
              <StatusBadge
                v-if="badge(r)"
                :tone="badge(r)!.tone"
                :label="badge(r)!.label"
              />
              <template #trailing>
                <FieldNumber
                  v-if="r.items.length > 1 && countOf(r)"
                  :model-value="countOf(r)"
                  :min="0"
                  :max="r.available ?? r.items.length"
                  :aria-label="t('inventory.borrow.how-many', { name: r.name })"
                  @update:model-value="setCount(r, Number($event ?? 0))"
                />
                <UButton
                  v-else-if="r.items.length === 1 && has(r.items[0]!.id)"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-check"
                  :label="t('inventory.borrow.added')"
                  :aria-label="t('inventory.borrow.added-named', { name: r.name })"
                  @click="remove(r.items[0]!.id)"
                />
                <UButton
                  v-else
                  color="neutral"
                  variant="outline"
                  icon="i-lucide-plus"
                  :label="t('inventory.borrow.add')"
                  :aria-label="t('inventory.borrow.add-named', { name: r.name })"
                  :disabled="r.available === 0"
                  @click="r.items.length > 1 ? setCount(r, 1) : add(r.items[0]!)"
                />
              </template>
            </RecordListItem>
          </RecordList>
        </PageSection>
      </DataBoundary>
    </div>
    <InventoryRequestPanel v-model:open="requesting" />
  </PageFrame>
</template>
