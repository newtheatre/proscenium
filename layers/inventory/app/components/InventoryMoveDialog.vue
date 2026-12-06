<!-- Moving items to another location (INV-14). A container takes its contents with it; an item in a
     container moves with the container, and one on loan does not move here (I5, I6). -->
<script setup lang="ts">
import type { ItemOptions, Place } from '../../shared/items'

const items = defineModel<{ id: string, tag: string, homeLocationId: string }[]>('items', { required: true })
const emit = defineEmits<{ moved: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const open = computed({ get: () => items.value.length > 0, set: (v) => { if (!v) items.value = [] } })
const locationId = ref<string | undefined>()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const moveForm = useFormRef('moveForm')
const locations = ref<Place[]>([])
const locationItems = computed(() => locationTree(locations.value).map(r => ({ value: r.location.id, label: r.path })))
const title = computed(() => items.value.length === 1 ? t('inventory.move.title-one', { tag: items.value[0]!.tag }) : t('inventory.move.title', { count: items.value.length }))

watch(open, async (now) => {
  if (!now) return
  refusal.value = null
  locationId.value = items.value.length === 1 ? items.value[0]!.homeLocationId : undefined
  if (locations.value.length) return
  try {
    locations.value = (await $api<ItemOptions>('/api/inventory/items/options')).locations
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
})

async function move() {
  if (!locationId.value) return
  refusal.value = null
  try {
    await $api('/api/inventory/items/move', { method: 'POST', body: { itemIds: items.value.map(i => i.id), locationId: locationId.value } })
    toast.add({ title: t('inventory.move.done', { count: items.value.length }), color: 'success' })
    items.value = []
    emit('moved')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
  >
    <template #body>
      <UForm
        id="inventory-move"
        ref="moveForm"
        class="space-y-4"
        :state="{ locationId }"
        :validate="() => needs({ locationId })"
        novalidate
        @submit="move"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="locationId"
          :label="t('inventory.move.to')"
          :help="t('inventory.move.help')"
          required
        >
          <USelectMenu
            v-model="locationId"
            value-key="value"
            :items="locationItems"
            class="min-w-64"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="inventory-move"
        :loading="moveForm?.loading"
        :label="t('inventory.move.action')"
      />
    </template>
  </UModal>
</template>
