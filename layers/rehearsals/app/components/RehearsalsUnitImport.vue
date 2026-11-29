<!-- Pasting the script's units (RH-08): one line each, such as "1.1 Elsinore battlements", a line
     ending in a colon naming the act of the lines after it. Shows how many units it will make. -->
<script setup lang="ts">
import { parseUnitLines } from '../../shared/units'

const props = defineProps<{ breakdown: Awaited<ReturnType<typeof useBreakdown>> }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useT()
const toast = useToast()
const { toRefusal } = useRefusal()
const lines = ref('')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const count = computed(() => parseUnitLines(lines.value).length)
const busy = ref(false)

watch(open, (now) => {
  if (!now) return
  lines.value = ''
  refusal.value = null
})

async function save() {
  refusal.value = null
  busy.value = true
  try {
    const { made, skipped } = await props.breakdown.importLines(lines.value)
    toast.add({ title: t('rehearsals.breakdown.pasted', { count: made }), description: skipped.length ? t('rehearsals.breakdown.skipped', { labels: skipped.join(', ') }) : undefined, color: 'success' })
    open.value = false
  }
  catch (e) { refusal.value = toRefusal(e) }
  finally { busy.value = false }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('rehearsals.breakdown.paste')"
    :description="t('rehearsals.breakdown.paste-help')"
  >
    <template #body>
      <div class="space-y-3">
        <RefusalNotice :refusal="refusal" />
        <UTextarea
          v-model="lines"
          :rows="12"
          :aria-label="t('rehearsals.breakdown.paste')"
          :placeholder="t('rehearsals.breakdown.paste-example')"
          class="font-mono"
        />
        <p class="text-sm text-muted">
          {{ t('rehearsals.breakdown.will-make', { count }) }}
        </p>
      </div>
    </template>
    <template #footer>
      <UButton
        :label="t('rehearsals.breakdown.make')"
        :disabled="!count"
        :loading="busy"
        @click="save"
      />
    </template>
  </UModal>
</template>
