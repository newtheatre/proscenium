<!-- A grant application's files (FR-49): the funder's guidance, the bid sent and the award letter.
     Each opens in a new tab; a manager adds one, which the platform checks first, or removes one. -->
<script setup lang="ts">
import type { GrantFile } from '../composables/useGrantText'

const props = defineProps<{ grantId: string, files: GrantFile[], canManage: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const input = useTemplateRef<HTMLInputElement>('input')
const busy = ref(false)
const problem = ref('')
const base = computed(() => `/api/fundraising/grants/${props.grantId}/files`)
const nameOf = (f: GrantFile) => f.name ?? t('fundraising.grant-files.file')
const stateWord = (f: GrantFile) => f.state === 'pending' ? t('fundraising.grant-files.checking') : f.state === 'rejected' ? t('fundraising.grant-files.refused') : null

async function add(event: Event) {
  const target = event.target as HTMLInputElement
  const chosen = [...(target.files ?? [])]
  target.value = ''
  if (!chosen.length) return
  problem.value = ''
  busy.value = true
  try {
    for (const file of chosen) {
      try {
        await $api(base.value as string, { method: 'POST', query: { name: file.name }, body: file, headers: { 'content-type': file.type || 'application/octet-stream' } })
      }
      catch (e) {
        problem.value = t('fundraising.grant-files.not-added', { name: file.name, reason: toRefusal(e).reason })
      }
    }
  }
  finally {
    busy.value = false
    emit('changed')
  }
}
async function remove(f: GrantFile) {
  problem.value = ''
  try {
    await $api(`${base.value}/${f.id}` as string, { method: 'DELETE', body: {} })
  }
  catch (e) {
    problem.value = toRefusal(e).reason
  }
  emit('changed')
}
</script>

<template>
  <div class="space-y-4">
    <EmptyState
      v-if="!files.length"
      icon="i-lucide-paperclip"
      :title="t('fundraising.grant-files.none')"
      :description="t('fundraising.grant-files.none-help')"
    />
    <RecordList
      v-else
      :label="t('fundraising.grant-files.label')"
    >
      <RecordListItem
        v-for="f in files"
        :key="f.id"
        :icon="f.mediaType.startsWith('image/') ? 'i-lucide-image' : 'i-lucide-file-text'"
        :name="nameOf(f)"
        :to="f.state === 'ready' ? `/files/${f.id}` : undefined"
        :description="stateWord(f) ?? undefined"
      >
        <template
          v-if="canManage"
          #trailing
        >
          <IconButton
            icon="i-lucide-x"
            :label="t('fundraising.grant-files.remove', { name: nameOf(f) })"
            @click="remove(f)"
          />
        </template>
      </RecordListItem>
    </RecordList>
    <template v-if="canManage">
      <input
        ref="input"
        type="file"
        class="sr-only"
        accept="image/*,application/pdf"
        multiple
        :aria-label="t('fundraising.grant-files.add')"
        tabindex="-1"
        @change="add"
      >
      <UButton
        icon="i-lucide-paperclip"
        color="neutral"
        variant="outline"
        :loading="busy"
        :label="t('fundraising.grant-files.add')"
        @click="input?.click()"
      />
    </template>
    <p
      v-if="problem"
      class="text-sm text-error"
      role="alert"
    >
      {{ problem }}
    </p>
  </div>
</template>
