<!-- Files in a handover pack (part 5): a spreadsheet, a contract or a photo of the key safe, each opened
     in a new tab. Adding and removing stop once the pack is received. -->
<script setup lang="ts">
import type { PackAttachment } from '../../server/handover/attachments'
import { HANDOVER_LIMITS } from '../../shared/governance'

const props = defineProps<{ files: PackAttachment[], canWrite: boolean, busy: boolean }>()
const emit = defineEmits<{ add: [files: File[]], remove: [file: PackAttachment] }>()
const { t } = useT()
const picked = ref<File[]>([])
const room = computed(() => props.files.length < HANDOVER_LIMITS.attachments)
watch(picked, (files) => {
  if (!files.length) return
  emit('add', [...files])
  picked.value = []
})
const KB = 1024 // not-policy: bytes in a kilobyte
const size = (bytes: number) => bytes < KB * KB ? t('governance.handover-record.size-kb', { size: Math.max(1, Math.round(bytes / KB)) }) : t('governance.handover-record.size-mb', { size: (bytes / KB / KB).toFixed(1) })
const icon = (f: PackAttachment) => f.mediaType.startsWith('image/') ? 'i-lucide-image' : 'i-lucide-file-text'
</script>

<template>
  <PageSection
    :title="t('governance.handover-record.files')"
    :description="t('governance.handover-record.files-help', { count: HANDOVER_LIMITS.attachments })"
  >
    <RecordList
      v-if="files.length"
      :label="t('governance.handover-record.files')"
      flush
    >
      <RecordListItem
        v-for="f in files"
        :key="f.id"
        :icon="icon(f)"
        :name="f.name ?? t('governance.handover-record.unnamed-file')"
        :description="size(f.byteSize)"
      >
        <template #trailing>
          <UButton
            :to="f.url"
            external
            target="_blank"
            color="neutral"
            variant="ghost"
            icon="i-lucide-external-link"
            :label="t('governance.handover-record.open-file')"
            :aria-label="t('governance.handover-record.open-file-named', { name: f.name ?? t('governance.handover-record.unnamed-file') })"
          />
          <IconButton
            v-if="canWrite"
            icon="i-lucide-trash-2"
            :label="t('governance.handover-record.remove-file-named', { name: f.name ?? t('governance.handover-record.unnamed-file') })"
            @click="emit('remove', f)"
          />
        </template>
      </RecordListItem>
    </RecordList>
    <p
      v-else
      class="text-muted"
    >
      {{ t('governance.handover-record.no-files') }}
    </p>
    <UFileUpload
      v-if="canWrite && room"
      v-model="picked"
      multiple
      :disabled="busy"
      accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
      :label="t('governance.handover-record.files-drop')"
      :description="t('governance.handover-record.files-types')"
      layout="list"
    />
  </PageSection>
</template>
