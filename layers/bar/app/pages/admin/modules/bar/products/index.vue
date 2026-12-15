<!-- Products (S11): the bar's categories, in till order, each with its products and their Standard
     prices. A product opens its own page for its sizes and prices on every list. Products are put in
     order within their category by dragging, or from the keyboard and the row's menu. Retired categories
     sit below a divider; the search finds a category or a product by name. The allergens home card
     opens it with ?allergens=unchecked, showing only products with a size whose labels are not checked. -->
<script setup lang="ts">
import type { CatalogueCategory as Category, CatalogueList as List, CatalogueProduct as Product, CategoryDraft, PresetName } from '../../../../../composables/useBarCatalogue'

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { offer } = useUndo()
const { data, status, error, refresh } = await useAPI<{ categories: Category[], lists: List[] }>('/api/bar/catalogue', { key: 'bar:catalogue' })

const standard = computed(() => data.value?.lists.find(l => l.standard)?.id)

const route = useRoute()
const uncheckedOnly = computed(() => route.query.allergens === 'unchecked')
const { data: unchecked, execute: loadUnchecked } = await useAPI<{ sizes: { variantId: string, productId: string }[] }>('/api/bar/allergens/unchecked', { key: 'bar:allergens-unchecked', immediate: uncheckedOnly.value, watch: false })
watch(uncheckedOnly, on => on && loadUnchecked())
const uncheckedProducts = computed(() => new Set((unchecked.value?.sizes ?? []).map(s => s.productId)))
const query = ref('')
const searching = ref(false)
const filtering = computed(() => !!query.value.trim() || uncheckedOnly.value)
const showRetired = ref(false)

const ordered = computed(() => catalogueSections(
  data.value?.categories ?? [],
  { query: query.value, uncheckedOnly: uncheckedOnly.value, unchecked: uncheckedProducts.value },
  (parent, name) => t('bar.screens.products.sub-title', { parent, name }),
))
const current = computed(() => ordered.value.filter(c => c.active))
const retired = computed(() => ordered.value.filter(c => !c.active))
// The products in a category's sub-categories, for one with none of its own.
const inSubCategories = (c: Category) => (data.value?.categories ?? []).filter(x => x.parentId === c.id).reduce((n, x) => n + x.products.length, 0)

// A category: new, or renamed, recoloured or retired.
const category = ref<CategoryDraft | null>(null)
const presets = ref<PresetName[]>([])
async function editCategory(c?: Category) {
  try {
    presets.value = (await $api<{ presets: PresetName[] }>('/api/bar/presets')).presets
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, description: toRefusal(e).remedy, color: 'error' })
    return
  }
  category.value = categoryDraft(c)
}
// Retiring a category takes it and its products off the till; they stay in it, to come back with it.
async function setCategoryActive(c: Category, active: boolean) {
  try {
    await $api(`/api/bar/categories/${c.id}` as string, { method: 'PATCH', body: { active } })
    await refresh()
    const count = c.products.filter(p => p.active).length
    offer(active ? t('bar.screens.products.category-restored', { name: c.name }) : t('bar.screens.products.category-retired-toast', { name: c.name, count }), async () => {
      await $api(`/api/bar/categories/${c.id}` as string, { method: 'PATCH', body: { active: !active } })
      await refresh()
    })
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
}

// A new product: the two-step window, opened on a category's usual preset when it has one.
const adding = ref(false)
const addingTo = ref<string | undefined>()
const categoryItems = computed(() => (data.value?.categories ?? []).filter(c => c.active).map(c => ({ value: c.id, label: c.name })))
function newProduct(c?: Category) {
  addingTo.value = c?.id
  adding.value = true
}

// The row goes to its new place at once, then the server is told; a refusal puts the list back.
async function move(p: Product, to: number) {
  const home = data.value?.categories.find(c => c.products.some(x => x.id === p.id))
  const from = home?.products.findIndex(x => x.id === p.id) ?? -1
  if (!home || from < 0 || to < 0 || to >= home.products.length || from === to) return
  const next = [...home.products]
  next.splice(to, 0, next.splice(from, 1)[0]!)
  home.products = next
  try {
    await $api(`/api/bar/products/${p.id}/move` as string, { method: 'POST', body: { to } })
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
  await refresh()
}
</script>

<template>
  <PageFrame :title="t('bar.navigation.products.label')">
    <template #primary>
      <div class="flex items-center gap-2">
        <SearchToggle
          v-model="query"
          v-model:open="searching"
          :label="t('bar.screens.products.search')"
        />
        <UButton
          icon="i-lucide-plus"
          :label="t('bar.screens.products.new-product')"
          :disabled="!categoryItems.length"
          :ui="{ label: searching ? 'max-sm:sr-only' : '' }"
          @click="newProduct()"
        />
      </div>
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
        <EmptyState
          v-if="!data.categories.length"
          icon="i-lucide-beer"
          :title="t('bar.screens.products.empty-title')"
          :description="t('bar.screens.products.empty')"
          :action="{ label: t('bar.screens.products.new-category'), icon: 'i-lucide-plus', onClick: () => editCategory() }"
        />
        <template v-else>
          <UAlert
            v-if="uncheckedOnly"
            color="neutral"
            variant="subtle"
            icon="i-lucide-filter"
            :title="t('bar.screens.products.unchecked-only')"
            :actions="[{ label: t('bar.screens.products.show-all'), to: '/admin/modules/bar/products', color: 'neutral', variant: 'outline' }]"
          />
          <p
            v-if="filtering && !ordered.length"
            class="text-sm text-muted"
          >
            {{ query.trim() ? t('bar.screens.products.no-match') : t('bar.screens.products.all-checked') }}
          </p>
        </template>
        <div
          v-if="current.length"
          class="space-y-6"
        >
          <BarCategorySection
            v-for="c in current"
            :key="c.id"
            :category="c"
            :standard-id="standard"
            :in-sub-categories="inSubCategories(c)"
            :searching="filtering"
            @add="newProduct(c)"
            @edit="editCategory(c)"
            @active="on => setCategoryActive(c, on)"
            @move="move"
          />
        </div>
        <CollapsibleDivider
          :open="showRetired || filtering"
          :label="t('bar.screens.products.retired-categories')"
          :count="retired.length"
          @update:open="v => showRetired = v"
        >
          <div class="mt-4 space-y-6">
            <BarCategorySection
              v-for="c in retired"
              :key="c.id"
              :category="c"
              :standard-id="standard"
              :in-sub-categories="inSubCategories(c)"
              :searching="filtering"
              @edit="editCategory(c)"
              @active="on => setCategoryActive(c, on)"
              @move="move"
            />
          </div>
        </CollapsibleDivider>
        <UButton
          v-if="data.categories.length"
          color="neutral"
          variant="outline"
          icon="i-lucide-plus"
          :label="t('bar.screens.products.new-category')"
          @click="editCategory()"
        />
      </div>
    </DataBoundary>

    <BarChoices />

    <BarCategoryEdit
      v-if="data"
      v-model:category="category"
      :categories="data.categories"
      :presets="presets"
      :refresh="refresh"
    />

    <BarAddProduct
      v-if="data"
      v-model:open="adding"
      :category-id="addingTo"
      :categories="data.categories"
      :lists="data.lists"
      @added="refresh()"
      @presets="refresh()"
    />
  </PageFrame>
</template>
