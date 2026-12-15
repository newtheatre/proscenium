<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { ProductionCredit } from '../composables/useProductionCredits'

// A production's credits (C-09): who made the show, by section, each with a printed name and a role,
// linked to a person's account or not. Credits are dragged into order within their section. A linked person
// is told, and may change who sees their own credit from their account. Given a performance, it lists
// the credits for that date only (C-61), each for the whole performance or for one act in its line-up.
const props = defineProps<{ productionId: string, creditsPublic: boolean, performanceId?: string, acts?: { id: string, name: string }[] }>()

const { t } = useT()
const { data, status, error, refresh, refusal, grouped, remove, order, moved } = await useProductionCredits(props.productionId, props.performanceId)
const actName = (c: ProductionCredit) => c.lineUpId ? props.acts?.find(a => a.id === c.lineUpId)?.name ?? t('core.production-credits.act-gone') : null
const TONES = { public: 'success', members: 'info', hidden: 'neutral' } as const
const openSections = computed(() => (data.value?.sections ?? []).filter(s => !s.retired))

const open = ref(false)
const editing = ref<ProductionCredit | null>(null)
function start(credit?: ProductionCredit) {
  editing.value = credit ?? null
  refusal.value = null
  open.value = true
}

// A credit moves by drag, arrow keys or menu.
type Grouped = { id: string, credits: ProductionCredit[] }
async function place(section: Grouped, from: number, to: number) {
  if (to < 0 || to >= section.credits.length || from === to) return
  const ids = section.credits.map(c => c.id)
  const [id] = ids.splice(from, 1)
  ids.splice(to, 0, id!)
  await order(section.id, ids, { credit: section.credits[from]!, place: to + 1, count: ids.length })
}
function actions(section: Grouped, c: ProductionCredit, i: number): DropdownMenuItem[][] {
  return [
    [{ label: t('core.production-credits.edit'), icon: 'i-lucide-pencil', onSelect: () => start(c) }],
    [
      { label: t('core.production-credits.move-up'), icon: 'i-lucide-arrow-up', disabled: i === 0, onSelect: () => { void place(section, i, i - 1) } },
      { label: t('core.production-credits.move-down'), icon: 'i-lucide-arrow-down', disabled: i === section.credits.length - 1, onSelect: () => { void place(section, i, i + 1) } },
    ],
    [{ label: t('core.production-credits.remove'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => { void remove(c) } }],
  ]
}
</script>

<template>
  <PageSection
    :title="performanceId ? t('core.production-credits.title.date') : t('core.production-credits.title')"
    :description="performanceId ? t('core.production-credits.description.date') : t('core.production-credits.description')"
  >
    <template #actions>
      <UButton
        :label="t('core.production-credits.add')"
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
        :disabled="!openSections.length"
        @click="start()"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div class="space-y-4">
        <RefusalNotice :refusal="refusal" />
        <UAlert
          v-if="!props.creditsPublic && data?.credits.length"
          color="neutral"
          icon="i-lucide-eye-off"
          :title="t('core.production-credits.not-public')"
        />
        <EmptyState
          v-if="data && !data.credits.length"
          icon="i-lucide-scroll-text"
          :title="t('core.production-credits.empty')"
          :description="performanceId ? t('core.production-credits.empty.date') : t('core.production-credits.empty.description')"
        />
        <section
          v-for="section in grouped.filter(s => s.credits.length)"
          :key="section.id"
          :aria-labelledby="`credits-${section.id}`"
          class="space-y-2"
        >
          <h3
            :id="`credits-${section.id}`"
            class="font-medium text-highlighted"
          >
            {{ section.label }}
          </h3>
          <SortableList
            :label="section.label"
            @reorder="({ from, to }) => place(section, from, to)"
          >
            <SortableRow
              v-for="(c, i) in section.credits"
              :id="c.id"
              :key="c.id"
              :index="i"
              :icon="c.accountId ? 'i-lucide-user-round-check' : 'i-lucide-user-round'"
              :name="`${c.creditedName}, ${c.role}`"
              :description="[actName(c) && t('core.production-credits.for-act', { act: actName(c)! }), c.accountId ? t('core.production-credits.linked', { name: c.accountLabel ?? t('core.production-credits.an-account') }) : t('core.production-credits.not-linked')].filter(Boolean).join(' · ')"
            >
              <template #leading>
                <IconButton
                  v-if="section.credits.length > 1"
                  :data-drag-handle="c.id"
                  icon="i-lucide-grip-vertical"
                  size="sm"
                  class="cursor-grab touch-none"
                  :label="t('core.production-credits.drag', { name: c.creditedName })"
                  aria-describedby="credits-order-help"
                />
              </template>
              <StatusBadge
                v-if="c.visibility !== 'public'"
                :tone="TONES[c.visibility]"
                :label="t(`core.production-credits.visibility.${c.visibility}`)"
              />
              <RowActions
                :items="actions(section, c, i)"
                :label="t('core.production-credits.actions', { name: c.creditedName })"
              />
            </SortableRow>
          </SortableList>
        </section>
        <span
          id="credits-order-help"
          class="sr-only"
        >{{ t('core.production-credits.order-help') }}</span>
        <span
          class="sr-only"
          aria-live="polite"
        >{{ moved }}</span>
      </div>
    </DataBoundary>

    <ProductionCreditDialog
      v-model:open="open"
      :production-id="productionId"
      :credit="editing"
      :sections="data?.sections ?? []"
      :performance-id="performanceId"
      :acts="acts"
      @saved="refresh()"
    />
  </PageSection>
</template>
