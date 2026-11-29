<!-- Merging a duplicate into the company kept (G5, CO-10): pick it, see what moves, then merge. The
     page offers Undo afterwards, within companies.merges.undo-for. -->
<script setup lang="ts">
import type { CompanyRow, MergePreview } from '../../shared/views'

const props = defineProps<{ company: { id: string, name: string } }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ merged: [merge: { mergeId: string, into: { id: string, name: string } }] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const choices = ref<{ value: string, label: string }[]>([])
const intoId = ref<string | undefined>()
const preview = ref<MergePreview | null>(null)

watch(open, async (now) => {
  if (!now) return
  refusal.value = null
  intoId.value = undefined
  preview.value = null
  const list = await $api<{ companies: CompanyRow[] }>('/api/companies')
  choices.value = list.companies.filter(c => !c.archived && c.id !== props.company.id).map(c => ({ value: c.id, label: c.name }))
})

watch(intoId, async (id) => {
  preview.value = null
  if (!id) return
  try {
    preview.value = await $api<MergePreview>(`/api/companies/${props.company.id}/merge` as string, { query: { intoId: id } })
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
})

const into = computed(() => choices.value.find(c => c.value === intoId.value))

async function merge() {
  const target = into.value
  if (!target) return
  refusal.value = null
  try {
    const { mergeId } = await $api<{ mergeId: string }>(`/api/companies/${props.company.id}/merge` as string, { method: 'POST', body: { intoId: target.value } })
    open.value = false
    emit('merged', { mergeId, into: { id: target.value, name: target.label } })
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('companies.merge.title', { name: company.name })"
    :description="t('companies.merge.description')"
  >
    <template #body>
      <div class="space-y-4">
        <RefusalNotice :refusal="refusal" />
        <UFormField
          :label="t('companies.merge.into')"
          name="intoId"
        >
          <USelectMenu
            v-model="intoId"
            :items="choices"
            value-key="value"
            :placeholder="t('companies.merge.pick')"
          />
        </UFormField>
        <p
          v-if="preview && into"
          class="text-sm text-muted"
        >
          {{ t('companies.merge.preview', { engagements: preview.engagements, contacts: preview.contacts, name: into.label }) }}
          <template v-if="preview.ended">
            {{ t('companies.merge.preview-ended', { count: preview.ended }) }}
          </template>
        </p>
      </div>
    </template>
    <template #footer>
      <UButton
        :label="t('companies.merge.button')"
        :disabled="!preview"
        loading-auto
        @click="merge"
      />
    </template>
  </UModal>
</template>
