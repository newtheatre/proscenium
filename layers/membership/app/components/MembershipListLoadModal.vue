<!-- Loading a verification list from a file (MEM-20): read in the browser, tried first, then loaded
     once the officer has seen the outcome. -->
<script setup lang="ts">
interface Loaded { loaded: number, wouldLoad?: number, refused: { line: number, reason: string }[] }

const props = defineProps<{ base: string, keyKind: 'email' | 'reference' }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ loaded: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()

const file = ref<File | null>(null)
const preview = ref<Loaded | null>(null)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
async function send(dryRun: boolean): Promise<Loaded | null> {
  refusal.value = null
  try {
    return await $api<Loaded>(`${props.base}/import` as string, { method: 'POST', body: { file: await file.value!.text(), dryRun } })
  }
  catch (e) {
    refusal.value = toRefusal(e)
    return null
  }
}
watch(file, async (f) => {
  preview.value = f ? await send(true) : null
})
async function load() {
  const done = await send(false)
  if (!done) return
  toast.add({ title: t('membership.screens.list.loaded', { count: done.loaded }), color: 'success' })
  file.value = null
  open.value = false
  emit('loaded')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('membership.screens.list.load')"
    :description="t(`membership.screens.list.load-help-${keyKind}`)"
    @after:leave="file = null"
  >
    <template #body>
      <div class="space-y-4">
        <RefusalNotice :refusal="refusal" />
        <UFileUpload
          v-model="file"
          accept=".csv,text/csv,text/plain"
          :label="t('membership.screens.list.file')"
          :description="t('membership.screens.list.file-help')"
          class="w-full"
        />
        <UAlert
          v-if="preview"
          :color="preview.refused.length ? 'warning' : 'success'"
          variant="subtle"
          :title="t('membership.screens.list.would-load', { count: preview.wouldLoad ?? 0 })"
        >
          <template
            v-if="preview.refused.length"
            #description
          >
            <p>{{ t('membership.screens.list.refused', { count: preview.refused.length }) }}</p>
            <ul class="list-disc ps-5">
              <li
                v-for="r in preview.refused.slice(0, 10)"
                :key="r.line"
              >
                {{ t('membership.screens.list.refused-line', { line: r.line, reason: t(`membership.screens.list.reasons.${r.reason}`) }) }}
              </li>
            </ul>
          </template>
        </UAlert>
      </div>
    </template>
    <template #footer>
      <UButton
        icon="i-lucide-upload"
        loading-auto
        :disabled="!preview?.wouldLoad"
        :label="t('membership.screens.list.load-button')"
        @click="load"
      />
    </template>
  </UModal>
</template>
