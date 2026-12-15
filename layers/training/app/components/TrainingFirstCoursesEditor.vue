<!-- K2: the courses to take first before this one, in order, which a manager chooses. Learners see
     them on the course (M3) and trainers on the register (M8). -->
<script setup lang="ts">
import type { FirstCourse } from '../../server/first'
import type { Course } from '../../server/courses'

const props = defineProps<{ courseId: string }>()
const { t } = useT()
const act = useTrainingAct()
const toast = useToast()
const { toRefusal } = useRefusal()
const path = computed(() => `/api/training/courses/${encodeURIComponent(props.courseId)}/first`)
const { data, refresh } = useAPI<{ courses: FirstCourse[], edit: boolean }>(path, { key: `training:course-first:${props.courseId}`, lazy: true, server: false })

const editing = ref(false)
const chosen = ref<string[]>([])
const saving = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const { data: all } = useAPI<{ courses: Course[] }>('/api/training/courses', { key: 'training:course-options', lazy: true, server: false, immediate: false, watch: [editing] })
const items = computed(() => (all.value?.courses ?? []).filter(c => c.id !== props.courseId && c.status !== 'retired').map(c => ({ value: c.id, label: c.title })))
watch(editing, (now) => {
  if (!now) return
  chosen.value = (data.value?.courses ?? []).map(c => c.id)
  refusal.value = null
})

async function save() {
  saving.value = true
  refusal.value = null
  try {
    await act(path.value, { method: 'PUT', body: { courseIds: chosen.value } })
    toast.add({ title: t('training.first.saved'), color: 'success' })
    editing.value = false
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <PageSection
    v-if="data && (data.courses.length || data.edit)"
    :title="t('training.first.title')"
    :description="t('training.first.description')"
  >
    <template
      v-if="data.edit"
      #actions
    >
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-pencil"
        :label="t(data.courses.length ? 'training.first.edit' : 'training.first.add')"
        @click="editing = true"
      />
    </template>
    <RecordList
      v-if="data.courses.length"
      :label="t('training.first.title')"
    >
      <RecordListItem
        v-for="c in data.courses"
        :key="c.id"
        icon="i-lucide-graduation-cap"
        :name="c.title"
        :to="`/console/training/courses/${encodeURIComponent(c.id)}`"
      />
    </RecordList>
    <p
      v-else
      class="text-sm text-muted"
    >
      {{ t('training.first.none') }}
    </p>
    <UModal
      v-model:open="editing"
      :title="t('training.first.title')"
    >
      <template #body>
        <UForm
          id="training-first-courses-form"
          class="space-y-4"
          :state="{ courseIds: chosen }"
          novalidate
          @submit="save"
        >
          <RefusalNotice :refusal="refusal" />
          <UFormField
            name="courseIds"
            :label="t('training.first.field')"
            :help="t('training.first.help')"
          >
            <USelectMenu
              v-model="chosen"
              :items="items"
              value-key="value"
              multiple
              :placeholder="t('training.first.choose')"
            />
          </UFormField>
        </UForm>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            :label="t('training.first.cancel')"
            @click="editing = false"
          />
          <UButton
            type="submit"
            form="training-first-courses-form"
            :loading="saving"
            :label="t('training.first.save')"
          />
        </div>
      </template>
    </UModal>
  </PageSection>
</template>
