<!-- A new programme import (C-63): a spreadsheet or a pretalx schedule's address, the season it
     belongs to and, if it is a festival, its collection. Reading it makes nothing; the import's own
     page shows what would come in. -->
<script setup lang="ts">
interface Season { id: string, name: string, state: string }
interface Collection { id: string, name: string, seasonId: string | null, state: string }

const open = defineModel<boolean>('open', { default: false })

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { data: seasons } = await useAPI<{ rows: Season[] }>('/api/core/seasons', { key: 'core:seasons', query: { size: 100 } })
const { data: collections } = await useAPI<{ collections: Collection[] }>('/api/core/collections', { key: 'core:collections' })
const NONE = 'none' // the collection select's value for no collection
const form = reactive({ kind: 'spreadsheet' as 'spreadsheet' | 'pretalx', seasonId: '', collectionId: NONE, url: '' })
const file = ref<File | null>(null)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const importForm = useFormRef('importForm')

const kinds = computed(() => [
  { value: 'spreadsheet', label: t('core.imports.kinds.spreadsheet'), description: t('core.imports.kinds.spreadsheet-help') },
  { value: 'pretalx', label: t('core.imports.kinds.pretalx'), description: t('core.imports.kinds.pretalx-help') },
])
const seasonItems = computed(() => (seasons.value?.rows ?? []).filter(s => s.state !== 'archived').map(s => ({ value: s.id, label: s.name })))
const collectionItems = computed(() => [
  { value: NONE, label: t('core.imports.no-collection') },
  ...(collections.value?.collections ?? []).filter(c => c.state !== 'archived' && (!c.seasonId || c.seasonId === form.seasonId)).map(c => ({ value: c.id, label: c.name })),
])
watch(open, (now) => {
  if (!now) return
  Object.assign(form, { kind: 'spreadsheet', seasonId: seasonItems.value[0]?.value ?? '', collectionId: NONE, url: '' })
  file.value = null
  refusal.value = null
})
watch(() => form.seasonId, () => {
  if (!collectionItems.value.some(c => c.value === form.collectionId)) form.collectionId = NONE
})

function validate() {
  const errors: { name: string, message: string }[] = []
  if (!form.seasonId) errors.push({ name: 'seasonId', message: t('core.imports.season-needed') })
  if (form.kind === 'spreadsheet' && !file.value) errors.push({ name: 'file', message: t('core.imports.file-needed') })
  if (form.kind === 'pretalx' && !form.url.trim().startsWith('https://')) errors.push({ name: 'url', message: t('core.imports.url-needed') })
  return errors
}
async function read() {
  refusal.value = null
  const place = { seasonId: form.seasonId, collectionId: form.collectionId === NONE ? null : form.collectionId }
  try {
    const body = form.kind === 'spreadsheet' ? { kind: 'spreadsheet', file: await fileBase64(file.value!), ...place } : { kind: 'pretalx', url: form.url.trim(), ...place }
    const { id } = await $api<{ id: string }>('/api/core/imports' as string, { method: 'POST', body })
    open.value = false
    await navigateTo(`/console/programme/import/${id}`)
  }
  catch (e) {
    refusal.value = toRefusal(e)
    importForm.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('core.imports.new')"
    :description="t('core.imports.new-description')"
  >
    <template #body>
      <UForm
        id="programme-import-new"
        ref="importForm"
        :state="form"
        :validate="validate"
        class="space-y-4"
        novalidate
        @submit="read"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="kind"
          :label="t('core.imports.kind')"
        >
          <URadioGroup
            v-model="form.kind"
            :items="kinds"
          />
        </UFormField>
        <UFormField
          v-if="form.kind === 'spreadsheet'"
          name="file"
          :label="t('core.imports.file')"
          :help="t('core.imports.file-help')"
          required
        >
          <UFileUpload
            v-model="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            :label="t('core.imports.file-drop')"
            class="w-full"
          />
        </UFormField>
        <UFormField
          v-else
          name="url"
          :label="t('core.imports.url')"
          :help="t('core.imports.url-help')"
          required
        >
          <UInput
            v-model="form.url"
            type="url"
            inputmode="url"
            placeholder="https://pretalx.com/your-event/"
            maxlength="500"
          />
        </UFormField>
        <UFormField
          name="seasonId"
          :label="t('core.imports.season')"
          required
        >
          <USelect
            v-model="form.seasonId"
            :items="seasonItems"
          />
        </UFormField>
        <UFormField
          name="collectionId"
          :label="t('core.imports.collection')"
          :help="t('core.imports.collection-help')"
        >
          <USelect
            v-model="form.collectionId"
            :items="collectionItems"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="programme-import-new"
        icon="i-lucide-file-search"
        :loading="importForm?.loading"
        :label="t('core.imports.read')"
      />
    </template>
  </UModal>
</template>
