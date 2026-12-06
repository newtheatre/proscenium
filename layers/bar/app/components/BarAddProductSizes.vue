<!-- Adding a product: a row per size with its Standard price. Once the form has asked to confirm, a size
     left unpriced says so beside its price. -->
<script setup lang="ts">
import type { AddSize } from '../composables/useBarAddProduct'

const sizes = defineModel<AddSize[]>('sizes', { required: true })
defineProps<{ confirmUnpriced: boolean, standardName: string }>()

const { t } = useT()
const addRow = () => { sizes.value.push({ name: '', amountMinor: null }) }
const removeRow = (i: number) => { sizes.value.splice(i, 1) }
</script>

<template>
  <div class="space-y-2">
    <div
      v-for="(s, i) in sizes"
      :key="i"
      class="grid grid-cols-[1fr_1fr_auto] items-start gap-2"
    >
      <UFormField :name="`sizes.${i}.name`">
        <UInput
          v-model="s.name"
          :aria-label="t('bar.screens.add-product.size-name', { n: i + 1 })"
          :placeholder="t('bar.screens.product.size-name')"
        />
      </UFormField>
      <UFormField :name="`sizes.${i}.amountMinor`">
        <FieldMoney
          v-model="s.amountMinor"
          :aria-label="t('bar.screens.add-product.size-price', { n: i + 1 })"
        />
        <p
          v-if="confirmUnpriced && s.amountMinor === null && s.name.trim()"
          class="mt-1 text-xs text-warning"
        >
          {{ t('bar.screens.add-product.unpriced', { size: s.name, list: standardName }) }}
        </p>
      </UFormField>
      <IconButton
        icon="i-lucide-x"
        :label="t('bar.screens.add-product.remove-size', { n: i + 1 })"
        :disabled="sizes.length === 1"
        @click="removeRow(i)"
      />
    </div>
    <UButton
      color="neutral"
      variant="outline"
      icon="i-lucide-plus"
      :label="t('bar.screens.product.add-size')"
      :disabled="sizes.length >= 8"
      @click="addRow"
    />
  </div>
</template>
