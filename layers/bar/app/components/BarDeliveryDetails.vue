<!-- A draft delivery's details: where it goes, the supplier and the delivery note number. A supplier
     typed that is not on the list can be added from the box (`create`), and is then chosen. -->
<script setup lang="ts">
const locationId = defineModel<string>('locationId', { required: true })
const supplierTermId = defineModel<string>('supplierTermId', { required: true })
const supplierRef = defineModel<string>('supplierRef', { required: true })
const props = defineProps<{ locations: { id: string, name: string }[], suppliers: { id: string, label: string }[], none: string, adding: boolean }>()
const emit = defineEmits<{ create: [label: string] }>()

const { t } = useT()
const locationItems = computed(() => props.locations.map(l => ({ value: l.id, label: l.name })))
const supplierItems = computed(() => [{ value: props.none, label: t('bar.screens.deliveries.no-supplier') }, ...props.suppliers.map(s => ({ value: s.id, label: s.label }))])
</script>

<template>
  <PageSection :title="t('bar.screens.deliveries.details')">
    <div class="grid gap-4 sm:grid-cols-3">
      <UFormField
        :label="t('bar.screens.deliveries.location')"
        :help="t('bar.screens.deliveries.location-help')"
        name="locationId"
        required
      >
        <USelectMenu
          v-model="locationId"
          :items="locationItems"
          value-key="value"
        />
      </UFormField>
      <UFormField
        :label="t('bar.screens.deliveries.supplier')"
        :help="t('bar.screens.deliveries.supplier-help')"
        name="supplierTermId"
      >
        <USelectMenu
          v-model="supplierTermId"
          :items="supplierItems"
          value-key="value"
          create-item
          :loading="adding"
          @create="label => emit('create', label)"
        >
          <template #create-item-label="{ item }">
            {{ t('bar.screens.deliveries.add-supplier', { name: item }) }}
          </template>
        </USelectMenu>
      </UFormField>
      <UFormField
        :label="t('bar.screens.deliveries.note-number')"
        name="supplierRef"
      >
        <UInput
          v-model="supplierRef"
          :maxlength="40"
        />
      </UFormField>
    </div>
  </PageSection>
</template>
