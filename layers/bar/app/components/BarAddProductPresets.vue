<!-- Adding a product, step 1: the kinds of product as large tiles, built-in first, then the theatre's
     own presets, which can be renamed or deleted from their tiles. -->
<script setup lang="ts">
import type { Preset } from '../composables/useBarAddProduct'

const props = defineProps<{ presets: Preset[] }>()
const emit = defineEmits<{ choose: [preset: Preset], rename: [preset: Preset], delete: [preset: Preset] }>()

const { t } = useT()
const { presetName, presetHint } = useBarPresetWords()
const builtIns = computed(() => props.presets.filter(p => p.builtIn))
const own = computed(() => props.presets.filter(p => !p.builtIn))
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <UButton
        v-for="p in builtIns"
        :key="p.id"
        color="neutral"
        variant="outline"
        class="h-auto flex-col items-start gap-0.5 p-3 text-start"
        @click="emit('choose', p)"
      >
        <span class="font-semibold">{{ presetName(p) }}</span>
        <span class="text-sm font-normal text-muted">{{ presetHint(p) }}</span>
      </UButton>
    </div>
    <div
      v-if="own.length"
      class="space-y-2"
    >
      <p class="text-sm font-medium">
        {{ t('bar.screens.add-product.your-presets') }}
      </p>
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div
          v-for="p in own"
          :key="p.id"
          class="relative"
        >
          <UButton
            color="neutral"
            variant="outline"
            class="h-full w-full flex-col items-start gap-0.5 p-3 pe-10 text-start"
            @click="emit('choose', p)"
          >
            <span class="font-semibold">{{ presetName(p) }}</span>
            <span class="text-sm font-normal text-muted">{{ presetHint(p) }}</span>
          </UButton>
          <RowActions
            class="absolute end-1 top-1"
            :label="t('bar.screens.add-product.preset-actions', { name: presetName(p) })"
            :items="[
              { label: t('bar.screens.add-product.rename-preset'), icon: 'i-lucide-pencil', onSelect: () => emit('rename', p) },
              { label: t('bar.screens.add-product.delete-preset'), icon: 'i-lucide-trash-2', color: 'error', onSelect: () => emit('delete', p) },
            ]"
          />
        </div>
      </div>
    </div>
  </div>
</template>
