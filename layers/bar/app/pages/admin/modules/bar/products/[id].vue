<!-- A product (S11): its name, category and age check, and its sizes with a price on each list. A
     price is never edited: setting one writes a new price from now or a later moment, so a sale already
     rung up keeps what it was charged. A size or product that has been sold is retired, not deleted. -->
<script setup lang="ts">
import type { PriceList, ProductPage, Variant } from '../../../../../composables/useBarProduct'

const { t } = useT()
const route = useRoute()
const { $api } = useNuxtApp()
const { money } = await useMoney()
const { toRefusal } = useRefusal()
const toast = useToast()
const { offer } = useUndo()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<ProductPage>(() => `/api/bar/products/${id.value}`, { key: `bar:product:${id.value}` })
const trail = computed(() => [{ label: t('bar.navigation.products.label'), to: '/admin/modules/bar/products' }])
const { shown, planned } = useBarProductPrices(money)
const { recipeText } = useBarRecipeWords(() => (data.value ? { ...data.value, groupIds: data.value.product.groupIds } : null))

// A product sold one way has a single size called Each, which the till never shows: its card says what it holds instead.
function sizeTitle(v: Variant): string {
  const sold = data.value?.product.variants.filter(x => !x.mixerMeasure) ?? []
  if (sold.length === 1 && v.name === 'Each' && v.active) return t(data.value?.canStock ? 'bar.screens.product.one-size' : 'bar.screens.product.one-size-prices')
  return v.active ? v.name : t('bar.screens.products.retired-name', { name: v.name })
}
const isMixer = computed(() => !!data.value?.product.variants.some(v => v.mixerMeasure && v.active))
const groupNames = computed(() => (data.value?.product.groupIds ?? []).map(g => data.value!.groups.find(x => x.id === g)?.name).filter(Boolean).join(', '))

// The windows: the product's own fields, a size, its recipe, and a price on one list.
const editing = ref(false)
const sizing = ref<{ variant?: Variant } | null>(null)
const recipeOf = ref<Variant | null>(null)
const pricing = ref<{ variant: Variant, list: PriceList } | null>(null)

async function patch(body: Record<string, unknown>) {
  await $api(`/api/bar/products/${id.value}` as string, { method: 'PATCH', body })
  await refresh()
}
async function setActive(active: boolean) {
  try {
    await patch({ active })
    offer(active ? t('bar.screens.product.restored') : t('bar.screens.product.retired'), () => patch({ active: !active }))
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
}
async function setSizeActive(v: Variant, active: boolean) {
  try {
    await $api(`/api/bar/variants/${v.id}` as string, { method: 'PATCH', body: { active } })
    await refresh()
    offer(active ? t('bar.screens.product.size-restored', { name: v.name }) : t('bar.screens.product.size-retired', { name: v.name }), async () => {
      await $api(`/api/bar/variants/${v.id}` as string, { method: 'PATCH', body: { active: !active } })
      await refresh()
    })
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
}
</script>

<template>
  <PageFrame
    :title="data?.product.name ?? t('bar.navigation.products.label')"
    :trail="trail"
  >
    <template #status>
      <StatusBadge
        v-if="data && !data.product.active"
        tone="neutral"
        :label="t('bar.screens.retired')"
      />
    </template>
    <template #primary>
      <UButton
        v-if="data"
        icon="i-lucide-plus"
        :label="t('bar.screens.product.add-size')"
        :disabled="!data.product.active"
        @click="sizing = {}"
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
        <PageSection :title="t('bar.screens.product.details')">
          <template #actions>
            <RowActions
              :label="t('bar.screens.product.actions', { name: data.product.name })"
              :items="[
                { label: t('bar.screens.product.edit'), icon: 'i-lucide-pencil', onSelect: () => { editing = true } },
                data.product.active
                  ? { label: t('bar.screens.product.retire'), icon: 'i-lucide-archive', onSelect: () => setActive(false) }
                  : { label: t('bar.screens.product.restore'), icon: 'i-lucide-archive-restore', onSelect: () => setActive(true) },
              ]"
            />
          </template>
          <FactStrip
            class="max-sm:grid-cols-1! lg:grid-cols-4!"
            :facts="[
              { label: t('bar.screens.products.category'), value: data.categories.find(c => c.id === data!.product.categoryId)?.name ?? '' },
              { label: t('bar.screens.product.age-check'), value: (data.product.ageRestricted ? t('bar.screens.product.age-yes') : t('bar.screens.product.age-no')) + (data.product.ageFromCategory ? ` ${t('bar.screens.product.from-category')}` : '') },
              { label: t('bar.screens.product.choices'), value: groupNames || t('bar.screens.product.no-choices') },
              { label: t('bar.screens.product.mixer'), value: isMixer ? t('bar.screens.product.mixer-yes') : t('bar.screens.product.mixer-no') },
            ]"
          />
        </PageSection>

        <BarProductAllergens
          v-if="data.canAllergens"
          :product-id="data.product.id"
          :variants="data.product.variants"
        />

        <PageSection
          v-for="v in data.product.variants.filter(x => x.active || !x.mixerMeasure)"
          :key="v.id"
          :title="sizeTitle(v)"
          :description="v.mixerMeasure ? t('bar.screens.product.mixer-measure-help') : v.barcode ? t('bar.screens.product.barcode-is', { barcode: v.barcode }) : undefined"
        >
          <template
            v-if="!v.mixerMeasure"
            #actions
          >
            <RowActions
              :label="t('bar.screens.product.size-actions', { name: v.name })"
              :items="[
                { label: t('bar.screens.product.edit-size'), icon: 'i-lucide-pencil', onSelect: () => { sizing = { variant: v } } },
                v.active
                  ? { label: t('bar.screens.product.retire-size'), icon: 'i-lucide-archive', onSelect: () => setSizeActive(v, false) }
                  : { label: t('bar.screens.product.restore-size'), icon: 'i-lucide-archive-restore', onSelect: () => setSizeActive(v, true) },
              ]"
            />
          </template>
          <RecordList
            v-if="!v.mixerMeasure || data.canStock"
            flush
            :label="t('bar.screens.product.prices-of', { name: v.name })"
          >
            <RecordListItem
              v-if="data.canStock"
              :name="t('bar.screens.product.recipe')"
              :description="recipeText(v)"
            >
              <UButton
                color="neutral"
                variant="outline"
                size="sm"
                :label="t('bar.screens.product.edit-recipe')"
                :aria-label="t('bar.screens.product.edit-recipe-of', { size: v.name })"
                @click="recipeOf = v"
              />
            </RecordListItem>
            <RecordListItem
              v-for="l in v.mixerMeasure ? [] : data.lists"
              :key="l.id"
              :name="l.name"
              :description="[shown(v, l), planned(v, l)].filter(Boolean).join(' · ')"
            >
              <UButton
                v-if="data.canPrice"
                color="neutral"
                variant="outline"
                size="sm"
                :label="v.prices.find(p => p.listId === l.id)?.from === 'list' ? t('bar.screens.product.change-price') : t('bar.screens.product.set-price')"
                :aria-label="t('bar.screens.product.set-price-on', { size: v.name, list: l.name })"
                @click="pricing = { variant: v, list: l }"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
      </div>
    </DataBoundary>

    <template v-if="data">
      <BarProductEdit
        v-model:open="editing"
        :product="data.product"
        :categories="data.categories"
        :groups="data.groups"
        :is-mixer="isMixer"
        :refresh="refresh"
      />
      <BarProductSize
        v-model:target="sizing"
        :product-id="data.product.id"
        :can-price="data.canPrice"
        :refresh="refresh"
      />
      <BarProductRecipe
        v-model:variant="recipeOf"
        :page="data"
        :refresh="refresh"
      />
      <BarProductPrice
        v-model:target="pricing"
        :refresh="refresh"
      />
    </template>
  </PageFrame>
</template>
