<!-- The bar across the top of a layer over a host's page (the builder's, the responses'): the title and
     what the form is for on the left, the layer's own actions and Close on the right. On a phone the
     title takes a line of its own, and up to two. -->
<script setup lang="ts">
defineProps<{ title: string, closing?: boolean }>()
const emit = defineEmits<{ close: [] }>()
defineSlots<{ status?: () => unknown, primary?: () => unknown }>()
const { t } = useT()
</script>

<template>
  <div class="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-default px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
    <div class="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-2">
      <!-- The window's own title is its heading for assistive technology; this is what the eye reads. -->
      <p
        class="min-w-0 text-lg font-semibold text-highlighted max-sm:line-clamp-2 sm:truncate"
        aria-hidden="true"
      >
        {{ title }}
      </p>
      <slot name="status" />
    </div>
    <div class="ms-auto flex shrink-0 items-center gap-2">
      <slot name="primary" />
      <UButton
        icon="i-lucide-x"
        :label="t('forms.screens.layer.close')"
        color="neutral"
        variant="outline"
        :loading="closing"
        @click="emit('close')"
      />
    </div>
  </div>
</template>
