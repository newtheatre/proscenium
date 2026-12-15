<!-- A nominee's photo (EL-15): shown small once checked, added or changed from a file or the camera,
     and removed, while nominations are open; the platform checks it before anyone sees it. -->
<script setup lang="ts">
import type { MyNomination } from '../../shared/views'

const props = defineProps<{ nomination: MyNomination }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useT()
const toast = useToast()
const { send, refusal } = useElectionsAct()
const input = useTemplateRef<HTMLInputElement>('input')
const path = computed(() => `/api/elections/nominations/${encodeURIComponent(props.nomination.id)}/photo`)
const { busy, problem, upload } = useFileUploads(() => path.value, (name, reason) => t('elections.photo.not-added', { name, reason }))

async function add(event: Event) {
  if (!await upload(event) || problem.value) return
  toast.add({ title: t('elections.photo.added'), description: t('elections.photo.checking'), color: 'success' })
  emit('changed')
}
async function remove() {
  if (!await send(path.value, {}, { method: 'DELETE' })) return
  toast.add({ title: t('elections.photo.removed'), color: 'success' })
  emit('changed')
}
</script>

<template>
  <div class="flex items-center gap-2">
    <UAvatar
      v-if="nomination.photo"
      :src="nomination.photo"
      :alt="t('elections.photo.alt', { name: nomination.ballotName })"
      size="md"
    />
    <input
      ref="input"
      type="file"
      accept="image/png,image/jpeg,image/webp"
      class="sr-only"
      tabindex="-1"
      @change="add"
    >
    <UButton
      icon="i-lucide-camera"
      color="neutral"
      variant="outline"
      size="sm"
      :loading="busy"
      :label="t(nomination.photo ? 'elections.photo.change' : 'elections.photo.add')"
      @click="input?.click()"
    />
    <IconButton
      v-if="nomination.photo"
      icon="i-lucide-x"
      :label="t('elections.photo.remove')"
      @click="remove"
    />
    <p
      v-if="problem || refusal"
      class="text-sm text-error"
      role="alert"
    >
      {{ problem || refusal?.reason }}
    </p>
  </div>
</template>
