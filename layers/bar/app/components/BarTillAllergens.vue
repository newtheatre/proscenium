<!-- The bar till's allergens sheet: a matrix of the products in view against the 14; tapping an
     allergen marks it as avoided for the sale. -->
<script setup lang="ts">
import type { MatrixSection } from '../../shared/allergen-matrix'

const open = defineModel<boolean>('open', { required: true })
const avoid = defineModel<string[]>('avoid', { required: true })
defineProps<{ sections: MatrixSection[], statement?: string | null }>()

const { t } = useT()
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('bar.desk.allergens.title')"
    :description="t('bar.desk.allergens.help')"
    :ui="{ header: 'pe-14', content: 'sm:max-w-5xl', body: 'flex min-h-0 flex-col gap-3 overflow-hidden' }"
  >
    <template #body>
      <BarAllergenMatrix
        v-model:avoid="avoid"
        :sections="sections"
        :caption="t('bar.desk.allergens.caption')"
        class="min-h-0"
      />
      <p
        v-if="statement"
        class="text-sm text-muted"
      >
        {{ statement }}
      </p>
    </template>
    <template
      v-if="avoid.length"
      #footer
    >
      <UButton
        color="neutral"
        variant="ghost"
        :label="t('bar.desk.allergens.clear')"
        @click="avoid = []"
      />
    </template>
  </UModal>
</template>
