<!-- The receipt, first in a claim item's dialog (wireframe A): on a phone the button opens the camera;
     elsewhere it chooses a photo or a PDF. Each chosen file shows small, and can be taken off again. -->
<script setup lang="ts">
import type { ReceiptPhotos } from '../composables/useReceiptPhotos'

const props = defineProps<{ photos: ReceiptPhotos, /** Receipts the item already has. */ kept: number }>()
const { t } = useT()
const input = useTemplateRef<HTMLInputElement>('input')
const files = computed(() => props.photos.files.value)
function chosen(event: Event) {
  const target = event.target as HTMLInputElement
  props.photos.add([...(target.files ?? [])])
  target.value = ''
}
</script>

<template>
  <UFormField
    name="receipt"
    :label="t('budgets.screens.claims.receipt')"
    :help="kept ? t('budgets.screens.claims.receipt-kept', { count: kept }) : t('budgets.screens.claims.receipt-help')"
  >
    <div class="space-y-3">
      <ul
        v-if="files.length"
        class="flex flex-wrap gap-2"
        :aria-label="t('budgets.screens.claims.receipts')"
      >
        <li
          v-for="(f, i) in files"
          :key="`${f.file.name}-${i}`"
          class="flex items-center gap-2 rounded-md border border-default px-2 py-1 text-sm"
        >
          <img
            v-if="f.preview"
            :src="f.preview"
            :alt="f.file.name"
            class="size-12 rounded object-cover"
          >
          <UIcon
            v-else
            name="i-lucide-file-text"
            class="size-6 text-muted"
          />
          <span class="max-w-40 truncate">{{ f.file.name }}</span>
          <IconButton
            icon="i-lucide-x"
            :label="t('budgets.screens.claims.receipt-remove', { name: f.file.name })"
            @click="photos.remove(i)"
          />
        </li>
      </ul>
      <input
        ref="input"
        type="file"
        class="sr-only"
        accept="image/*,application/pdf"
        capture="environment"
        multiple
        :aria-label="t('budgets.screens.claims.receipt-photograph')"
        tabindex="-1"
        @change="chosen"
      >
      <UButton
        icon="i-lucide-camera"
        color="neutral"
        variant="outline"
        block
        class="sm:w-auto"
        :label="t(files.length || kept ? 'budgets.screens.claims.receipt-another' : 'budgets.screens.claims.receipt-photograph')"
        @click="input?.click()"
      />
    </div>
  </UFormField>
</template>
