<!-- A stock location, new or changed: its name, and the venue or space it sits in. -->
<script setup lang="ts">
import { placeOf, type StockLocation } from '../composables/useBarStockSetup'

const target = defineModel<{ location?: StockLocation } | null>('target', { required: true })
const props = defineProps<{ placeItems: { value: string, label: string }[], refresh: () => Promise<unknown> }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const formEl = useTemplateRef<{ setErrors: (errors: { name: string, message: string }[]) => void }>('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const location = ref<{ id: string | null, name: string, place: string } | null>(null)
watch(target, (now) => {
  const l = now?.location
  refusal.value = null
  location.value = !now ? null : l ? { id: l.id, name: l.name, place: placeOf(l) } : { id: null, name: '', place: 'none' }
}, { immediate: true })
async function save() {
  const f = location.value!
  refusal.value = null
  const body = { name: f.name, spaceId: f.place.startsWith('s:') ? f.place.slice(2) : null, venueId: f.place.startsWith('v:') ? f.place.slice(2) : null }
  try {
    if (f.id) await $api(`/api/bar/stock/locations/${f.id}` as string, { method: 'PATCH', body })
    else await $api('/api/bar/stock/locations', { method: 'POST', body })
    toast.add({ title: t('bar.screens.stock.location-saved'), color: 'success' })
    target.value = null
    await props.refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    :open="!!target"
    :title="location?.id ? t('bar.screens.stock.edit-location') : t('bar.screens.stock.new-location')"
    @update:open="v => { if (!v) target = null }"
  >
    <template #body>
      <UForm
        v-if="location"
        id="bar-stock-location"
        ref="formEl"
        :state="location"
        :validate="() => needs({ name: location?.name })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          :label="t('bar.screens.stock.location-name')"
          :help="t('bar.screens.stock.location-name-help')"
          name="name"
          required
        >
          <UInput v-model="location.name" />
        </UFormField>
        <UFormField
          :label="t('bar.screens.stock.place')"
          :help="t('bar.screens.stock.place-help')"
          name="place"
        >
          <USelectMenu
            v-model="location.place"
            :items="placeItems"
            value-key="value"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-stock-location"
        :label="t('bar.screens.save')"
      />
    </template>
  </UModal>
</template>
