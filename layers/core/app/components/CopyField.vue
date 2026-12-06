<!-- Something to copy, such as a link or an address another service asks for: the text in a box that
     can be read and selected but not changed, and a Copy button that says Copied for a moment. Inside
     a UFormField the box takes the field's label; on its own, `label` names it. -->
<script setup lang="ts">
const props = defineProps<{
  value: string
  /** The box's accessible name when no UFormField labels it. */
  label?: string
  /** The Copy button's words, when "Copy" alone would not say what is copied. */
  copyLabel?: string
  /** A code or an address to be typed somewhere else exactly, in a fixed-width face. */
  mono?: boolean
}>()
const { t } = useT()
const toast = useToast()
const copied = ref(false)
let reset: ReturnType<typeof setTimeout> | undefined
async function copy() {
  try {
    await navigator.clipboard.writeText(props.value)
    copied.value = true
    clearTimeout(reset)
    reset = setTimeout(() => { copied.value = false }, 2000) // not-policy: how long the button says it copied
  }
  catch {
    toast.add({ title: t('core.copy-field.failed'), color: 'warning', icon: 'i-lucide-clipboard-x' })
  }
}
onBeforeUnmount(() => clearTimeout(reset))
</script>

<template>
  <div class="flex gap-2">
    <UInput
      :model-value="value"
      readonly
      :aria-label="label"
      class="min-w-0 flex-1"
      :ui="mono ? { base: 'font-mono text-xs' } : undefined"
      @focus="($event.target as HTMLInputElement).select()"
    />
    <UButton
      color="neutral"
      variant="outline"
      :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
      :label="copied ? t('core.copy-field.copied') : (copyLabel ?? t('core.copy-field.copy'))"
      @click="copy"
    />
    <span
      class="sr-only"
      aria-live="polite"
    >{{ copied ? t('core.copy-field.copied') : '' }}</span>
  </div>
</template>
