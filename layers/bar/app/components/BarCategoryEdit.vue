<!-- A bar category's window: new, or renamed, recoloured, moved under another, or given a usual preset. -->
<script setup lang="ts">
import type { CatalogueCategory, CategoryDraft, PresetName } from '../composables/useBarCatalogue'
import { categoryInput } from '../../server/input'

const category = defineModel<CategoryDraft | null>('category', { required: true })
const props = defineProps<{ categories: CatalogueCategory[], presets: PresetName[], refresh: () => Promise<unknown> }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const { offer } = useUndo()

const COLOURS = ['primary', 'secondary', 'success', 'info', 'warning', 'error', 'neutral'] as const
// Each colour with a swatch of itself beside its plain name.
const colourItems = computed(() => [{ value: 'none', label: t('bar.screens.products.colour-none') }, ...COLOURS.map(c => ({ value: c, label: t(`bar.screens.colours.${c}`), chip: { color: c } }))])
const presetLabel = (id: string) => {
  const p = props.presets.find(x => x.id === id)
  return !p ? '' : p.builtIn ? t(`bar.presets.${p.id.slice('builtin:'.length)}.name`) : p.name!
}
// A sub-category with no usual preset of its own takes its parent's, which "none" then names.
const presetItems = computed(() => {
  const parent = props.categories.find(c => c.id === category.value?.parentId)
  const none = parent?.usualPreset ? t('bar.screens.products.preset-as-parent', { parent: parent.name, preset: presetLabel(parent.usualPreset) }) : t('bar.screens.products.preset-none')
  return [{ value: 'none', label: none }, ...props.presets.map(p => ({ value: p.id, label: presetLabel(p.id) }))]
})
// A sub-category sits under a top-level category in use; one with sub-categories of its own stays top-level.
const parentItems = computed(() => {
  const all = props.categories
  const self = category.value?.id
  const hasChildren = !!self && all.some(c => c.parentId === self)
  const tops = hasChildren ? [] : all.filter(c => c.active && !c.parentId && c.id !== self)
  return [{ value: 'none', label: t('bar.screens.products.parent-none') }, ...tops.map(c => ({ value: c.id, label: c.name }))]
})
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const categoryEl = useFormRef('categoryEl')
watch(category, (c, before) => {
  if (c && c !== before) refusal.value = null
})
async function saveCategory() {
  const c = category.value!
  refusal.value = null
  try {
    const body = categoryBody(c)
    if (c.id) {
      const was = props.categories.find(x => x.id === c.id)
      await $api(`/api/bar/categories/${c.id}` as string, { method: 'PATCH', body })
      // Undo puts back what it was.
      const id = c.id
      offer(t('bar.screens.products.category-saved'), was && (async () => {
        await $api(`/api/bar/categories/${id}` as string, { method: 'PATCH', body: { name: was.name, colour: was.colour, parentId: was.parentId, ageRestricted: was.ageRestricted, usualPreset: was.usualPreset } })
        await props.refresh()
      }))
    }
    else {
      await $api('/api/bar/categories', { method: 'POST', body })
      toast.add({ title: t('bar.screens.products.category-saved'), color: 'success' })
    }
    category.value = null
    await props.refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
    categoryEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    :open="!!category"
    :title="category?.id ? t('bar.screens.products.edit-category') : t('bar.screens.products.new-category')"
    @update:open="v => { if (!v) category = null }"
  >
    <template #body>
      <UForm
        v-if="category"
        id="bar-category"
        ref="categoryEl"
        :state="category"
        :validate="() => bodyErrors(categoryInput, categoryBody(category!))"
        class="space-y-4"
        novalidate
        @submit="saveCategory"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          :label="t('bar.screens.products.category-name')"
          name="name"
          required
        >
          <UInput v-model="category.name" />
        </UFormField>
        <UFormField
          :label="t('bar.screens.products.colour')"
          :help="t('bar.screens.products.colour-help')"
          name="colour"
        >
          <USelect
            v-model="category.colour"
            :items="colourItems"
          />
        </UFormField>
        <UFormField
          :label="t('bar.screens.products.parent')"
          :help="t('bar.screens.products.parent-help')"
          name="parentId"
        >
          <USelectMenu
            v-model="category.parentId"
            :items="parentItems"
            value-key="value"
          />
        </UFormField>
        <UCheckbox
          v-model="category.ageRestricted"
          :label="t('bar.screens.products.category-age')"
          :description="t('bar.screens.products.category-age-help')"
        />
        <UFormField
          :label="t('bar.screens.products.usual-preset')"
          :help="t('bar.screens.products.usual-preset-help')"
          name="usualPreset"
        >
          <USelectMenu
            v-model="category.usualPreset"
            :items="presetItems"
            value-key="value"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-category"
        :loading="categoryEl?.loading"
        :label="t('bar.screens.save')"
      />
    </template>
  </UModal>
</template>
