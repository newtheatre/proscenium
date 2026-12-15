<!-- The Works tab of a production (C3, FE-10, FE-25): its works with a drag handle, image, title,
     artist, sale and state, an "Add a work" dialogue, the exhibition's settings, and the two prints. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Work, WorkFields } from '../../shared/works'

const props = defineProps<{ recordId: string }>()
const { t } = useT()
const { money } = useMoneyText()
const works = await useFestivalWorks(props.recordId)
const { data, status, error, refresh } = works
const editing = ref<Work | null>(null)
const formOpen = ref(false)
const settingsOpen = ref(false)
const manual = computed(() => (data.value?.exhibition?.orderBy ?? 'manual') === 'manual')
const prints = computed(() => `/console/festival/works/${encodeURIComponent(props.recordId)}`)

function edit(w: Work | null) {
  editing.value = w
  formOpen.value = true
}
const save = (fields: WorkFields, key: string) => editing.value ? works.update(editing.value.id, fields, key) : works.add(fields, key)
const TONE = { draft: 'neutral', shown: 'success', withdrawn: 'warning' } as const
const sale = (w: Work) => w.sale === 'for-sale' && w.price !== null ? money(w.price, data.value!.currency) : t(`festival.works.sale.${w.sale}`)

function actions(w: Work, i: number): DropdownMenuItem[][] {
  const count = data.value?.works.length ?? 0
  const state: DropdownMenuItem[] = w.state === 'draft'
    ? [{ label: t('festival.works.show'), icon: 'i-lucide-eye', onSelect: () => works.move(w, 'shown') }, { label: t('festival.works.delete'), icon: 'i-lucide-trash', color: 'error', onSelect: () => works.remove(w) }]
    : w.state === 'shown'
      ? [{ label: t('festival.works.withdraw'), icon: 'i-lucide-eye-off', onSelect: () => works.move(w, 'withdrawn') }]
      : [{ label: t('festival.works.show-again'), icon: 'i-lucide-eye', onSelect: () => works.move(w, 'shown') }]
  const order: DropdownMenuItem[] = manual.value
    ? [{ label: t('festival.works.move-up'), icon: 'i-lucide-arrow-up', disabled: i === 0, onSelect: () => works.reorder(i, i - 1) }, { label: t('festival.works.move-down'), icon: 'i-lucide-arrow-down', disabled: i === count - 1, onSelect: () => works.reorder(i, i + 1) }]
    : []
  const image: DropdownMenuItem[] = w.image ? [{ label: t('festival.works.remove-image'), icon: 'i-lucide-image-off', onSelect: () => works.removeImage(w) }] : []
  return [[{ label: t('festival.works.edit'), icon: 'i-lucide-pencil', onSelect: () => edit(w) }, ...image], state, order].filter(g => g.length)
}
function onHandleKey(event: KeyboardEvent, i: number) {
  if (event.key === 'ArrowUp' && i > 0) works.reorder(i, i - 1)
  else if (event.key === 'ArrowDown' && i < (data.value?.works.length ?? 0) - 1) works.reorder(i, i + 1)
  else return
  event.preventDefault()
}
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <div class="space-y-4">
        <div class="flex flex-wrap gap-2">
          <UButton
            :label="t('festival.works.add')"
            icon="i-lucide-plus"
            @click="edit(null)"
          />
          <UButton
            :label="t('festival.works.exhibition.title')"
            icon="i-lucide-settings"
            color="neutral"
            variant="outline"
            @click="settingsOpen = true"
          />
          <UButton
            v-if="d.works.length"
            :label="t('festival.works.labels')"
            icon="i-lucide-printer"
            color="neutral"
            variant="outline"
            :to="`${prints}/labels`"
          />
          <UButton
            v-if="d.works.length"
            :label="t('festival.works.price-list')"
            icon="i-lucide-printer"
            color="neutral"
            variant="outline"
            :to="`${prints}/price-list`"
          />
        </div>
        <EmptyState
          v-if="!d.works.length"
          icon="i-lucide-frame"
          :title="t('festival.works.none')"
          :description="t('festival.works.none-help')"
        />
        <template v-else>
          <SortableList
            :label="t('festival.record-tabs.works.label')"
            @reorder="m => manual && works.reorder(m.from, m.to)"
          >
            <SortableRow
              v-for="(w, i) in d.works"
              :id="w.id"
              :key="w.id"
              :index="i"
              :name="w.title"
              :description="[w.artistName, sale(w), w.location].filter(Boolean).join(' · ')"
              :muted="w.state === 'withdrawn'"
            >
              <template #leading>
                <IconButton
                  v-if="manual"
                  :data-drag-handle="w.id"
                  icon="i-lucide-grip-vertical"
                  size="sm"
                  class="cursor-grab touch-none"
                  :label="t('festival.works.order-handle', { title: w.title })"
                  aria-describedby="festival-works-order-help"
                  @keydown="onHandleKey($event, i)"
                />
                <img
                  v-if="w.image"
                  :src="w.image.url"
                  :alt="w.image.altText ?? ''"
                  class="size-10 shrink-0 rounded object-cover"
                >
                <span
                  v-else
                  class="flex size-10 shrink-0 items-center justify-center rounded bg-elevated"
                  aria-hidden="true"
                >
                  <UIcon
                    name="i-lucide-frame"
                    class="size-5 text-muted"
                  />
                </span>
              </template>
              <div class="flex shrink-0 items-center gap-2">
                <StatusBadge
                  :tone="TONE[w.state]"
                  :label="t(`festival.works.state.${w.state}`)"
                />
                <RowActions
                  :label="t('festival.works.actions', { title: w.title })"
                  :items="actions(w, i)"
                />
              </div>
            </SortableRow>
          </SortableList>
          <span
            id="festival-works-order-help"
            class="sr-only"
          >{{ t('festival.works.order-keys') }}</span>
        </template>
        <FestivalWorkForm
          v-model:open="formOpen"
          :work="editing"
          :production-id="d.productionId"
          :currency="d.currency"
          :save="save"
          :image="works.image"
          @saved="refresh()"
        />
        <FestivalExhibitionForm
          v-model:open="settingsOpen"
          :settings="d.exhibition"
          :save="works.saveExhibition"
          @saved="refresh()"
        />
      </div>
    </template>
  </DataBoundary>
</template>
