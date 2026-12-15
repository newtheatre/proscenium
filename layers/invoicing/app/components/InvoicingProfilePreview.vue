<!-- The first lines of the file an export profile would write now, for its opening range. -->
<script setup lang="ts">
const props = defineProps<{ profileId: string }>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { range } = useDates()
const preview = ref<{ from: string, to: string, rows: number, lines: string[] } | null>(null)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
watch(open, async (now) => {
  if (!now) return
  refusal.value = null
  preview.value = null
  try {
    preview.value = await $api(`/api/invoicing/exports/profiles/${props.profileId}/preview`)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('invoicing.screens.profile.preview')"
    :ui="{ content: 'sm:max-w-4xl' }"
  >
    <template #body>
      <RefusalNotice :refusal="refusal" />
      <div
        v-if="preview"
        class="space-y-2"
      >
        <p class="text-sm text-muted">
          {{ t('invoicing.screens.profile.preview-help', { range: range(preview.from, preview.to), count: preview.rows, n: preview.rows }) }}
        </p>
        <pre class="overflow-x-auto rounded-md bg-elevated p-3 text-xs">{{ preview.lines.join('\n') }}</pre>
      </div>
    </template>
  </UModal>
</template>
