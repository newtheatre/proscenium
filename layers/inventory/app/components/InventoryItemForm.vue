<!-- Adding an item, or several alike, with photos, and changing one (S3, INV-10, INV-11). Validated
     with the schema the server uses; a counted item is one row with a quantity. -->
<script setup lang="ts">
import { itemForm } from '../../shared/item-input'
import type { ItemDetail, ItemOptions } from '../../shared/items'

const props = defineProps<{ item: ItemDetail | null }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { data: options } = await useAPI<ItemOptions>('/api/inventory/items/options', { key: `inventory:item-options:${props.item?.id ?? 'new'}`, query: props.item ? { item: props.item.id } : {} })
const { fields, initial, body } = useItemForm(options, props.item)
const title = computed(() => props.item ? t('inventory.setup.edit-title', { name: `${props.item.tag} · ${props.item.name}` }) : t('inventory.items.add'))
const trail = computed(() => [
  { label: t('inventory.navigation.items.label'), to: '/console/inventory' },
  ...props.item ? [{ label: props.item.tag, to: `/console/inventory/items/${props.item.id}` }] : [],
])

const sendPhotos = useNewItemPhotos()
const toast = useToast()

async function submit(values: Record<string, unknown>) {
  const { categoryId, request, photos } = body(values)
  if (props.item) return $api(`/api/inventory/items/${props.item.id}`, { method: 'PUT', body: request })
  const added = await $api<{ itemIds: string[] }>(`/api/inventory/categories/${categoryId}/items`, { method: 'POST', body: request })
  const failed = photos.length ? await sendPhotos(added.itemIds, photos) : 0
  if (failed) toast.add({ title: t('inventory.item-form.photos-failed', { count: failed }), color: 'warning' })
  return added
}

// Labels are the next thing new kit needs (UX pass 3, inventory proposal 1).
function printLabels(result: unknown) {
  const ids = (result as { itemIds?: string[] } | undefined)?.itemIds
  return ids?.length ? { label: t('inventory.item-form.print-labels', { count: ids.length }), to: labelsFor(ids), icon: 'i-lucide-printer' } : undefined
}
</script>

<template>
  <PageForm
    :title="title"
    :description="item ? undefined : t('inventory.item-form.description-add')"
    :submit-label="item ? t('inventory.setup.save') : t('inventory.items.add')"
    :schema="itemForm"
    :fields="fields"
    :initial="initial"
    :submit="submit"
    :trail="trail"
    :return-to="item ? `/console/inventory/items/${item.id}` : '/console/inventory'"
    :saved-title="item ? undefined : t('inventory.item-form.added')"
    :saved-action="item ? undefined : printLabels"
  />
</template>
