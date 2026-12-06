<!-- A grant application's files (FR-49): the funder's guidance, the bid sent and the award letter.
     Each opens from its row; a manager adds one, which the platform checks first, or removes one. -->
<script setup lang="ts">
import type { GrantFile } from '../composables/useGrantText'

const props = defineProps<{ grantId: string, files: GrantFile[], canManage: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const toast = useToast()
const input = useTemplateRef<HTMLInputElement>('input')
const base = computed(() => `/api/fundraising/grants/${props.grantId}/files`)
const { busy, problem, upload } = useFileUploads(() => base.value, (name, reason) => t('fundraising.grant-files.not-added', { name, reason }))
const nameOf = (f: GrantFile) => f.name ?? t('fundraising.grant-files.file')
const stateWord = (f: GrantFile) => f.state === 'pending' ? t('fundraising.grant-files.checking') : f.state === 'rejected' ? t('fundraising.grant-files.refused') : null

async function add(event: Event) {
  if (await upload(event)) emit('changed')
}
async function remove(f: GrantFile) {
  problem.value = ''
  if (!(await confirm({ verb: t('fundraising.grant-files.remove-verb'), thing: nameOf(f), consequence: t('fundraising.grant-files.remove-consequence'), button: t('fundraising.grant-files.remove-button') }))) return
  try {
    await $api(`${base.value}/${f.id}` as string, { method: 'DELETE', body: {} })
    toast.add({ title: t('fundraising.grant-files.removed'), color: 'success' })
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
