<!-- The bar till's top line, one line even on a phone: where the till sells and at what prices, then
     search, the allergens sheet, the sale's own actions (the default slot) and refusing. Labels drop to
     their icons where there is no room. -->
<script setup lang="ts">
import type { Menu } from '../composables/useBarTillCatalogue'

const outletId = defineModel<string | undefined>('outletId', { required: true })
const query = defineModel<string>('query', { required: true })
const searching = defineModel<boolean>('searching', { required: true })
defineProps<{
  outlets: { value: string, label: string }[]
  menu: Menu | null
  /** Whether the menu has anything to search. */
  searchable: boolean
  hasAllergens: boolean
  avoiding: number
  hasLines: boolean
  locked: boolean
}>()
const emit = defineEmits<{ allergens: [], refuse: [] }>()

const { t } = useT()
</script>

<template>
  <div class="flex min-w-0 items-center gap-2">
    <USelect
      v-if="outlets.length > 1"
      v-model="outletId"
      :items="outlets"
      :disabled="locked || hasLines"
      :aria-label="t('bar.desk.outlet')"
      icon="i-lucide-store"
      class="min-w-0 max-w-[45%] sm:max-w-none sm:min-w-40"
    />
    <UBadge
      v-if="menu && menu.priceListStandard === false"
      :color="menu.priceListAllowed === false ? 'error' : 'info'"
      variant="subtle"
      icon="i-lucide-tags"
      class="min-w-0"
      :ui="{ label: 'truncate' }"
      :label="t('bar.desk.price-list', { name: menu.priceList })"
    />
    <div class="ms-auto flex shrink-0 items-center gap-1">
      <SearchToggle
        v-if="menu && searchable"
        v-model="query"
        v-model:open="searching"
        :label="t('bar.desk.search.label')"
      />
      <UButton
        v-if="hasAllergens"
        color="neutral"
        variant="ghost"
        icon="i-lucide-wheat"
        :ui="{ label: 'max-sm:sr-only' }"
        :label="avoiding ? t('bar.desk.allergens.button-avoiding', { count: avoiding }) : t('bar.desk.allergens.button')"
        @click="emit('allergens')"
      />
      <slot />
      <UButton
        v-if="menu?.ageCheck.enabled"
        color="neutral"
        variant="ghost"
        icon="i-lucide-ban"
        :ui="{ label: 'max-sm:sr-only' }"
        :label="hasLines ? t('bar.desk.refuse-sale') : t('bar.desk.record-refusal')"
        :disabled="locked"
        @click="emit('refuse')"
      />
    </div>
  </div>
</template>
