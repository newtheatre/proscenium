<!-- Applying a second template (PD-47): the tasks this production already has from another template
     are listed, and leaving them out is chosen to start with, so nothing is made twice. -->
<script setup lang="ts">
import type { TaskPage } from '../../shared/productions'

defineProps<{ template: TaskPage['templates'][number] | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ apply: [skipDuplicates: boolean] }>()
const { t } = useT()
const skip = ref(true)
watch(open, (now) => {
  if (now) skip.value = true
})
function apply() {
  open.value = false
  emit('apply', skip.value)
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="template ? t('productions.tasks.apply-title', { name: template.name }) : ''"
    :description="t('productions.tasks.apply-duplicates')"
  >
    <template #body>
      <div
        v-if="template"
        class="space-y-4"
      >
        <ul class="list-inside list-disc text-sm">
          <li
            v-for="title in template.duplicates"
            :key="title"
          >
            {{ title }}
          </li>
        </ul>
        <USwitch
          v-model="skip"
          :label="t('productions.tasks.apply-skip', { count: template.duplicates.length })"
        />
      </div>
    </template>
    <template #footer>
      <UButton
        class="ms-auto"
        :label="t('productions.tasks.apply-button')"
        icon="i-lucide-list-plus"
        @click="apply"
      />
    </template>
  </UModal>
</template>
