<!-- K6's "Award directly" (TR-20): a training record without the steps, for a course the reader may
     award, with a reason and the last day it is valid. Never to oneself; the server says so. -->
<script setup lang="ts">
const props = defineProps<{ accountId: string, name: string, courses: { value: string, label: string, expires: boolean }[] }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ awarded: [] }>()
const { t } = useT()
const act = useTrainingAct()
const toast = useToast()
const { refusal, busy, attempt } = useDialogAct()
const form = reactive({ courseId: '', reason: '', expiresOn: '' })
const course = computed(() => props.courses.find(c => c.value === form.courseId))
watch(open, (now) => {
  if (!now) return
  Object.assign(form, { courseId: props.courses.length === 1 ? props.courses[0]!.value : '', reason: '', expiresOn: '' })
  refusal.value = null
})

async function award() {
  const body = { accountId: props.accountId, reason: form.reason.trim(), expiresOn: course.value?.expires ? form.expiresOn : null }
  if (!await attempt(() => act(`/api/training/courses/${encodeURIComponent(form.courseId)}/awards`, { method: 'POST', body }))) return
  toast.add({ title: t('training.award-form.done', { name: props.name, course: course.value?.label ?? '' }), color: 'success' })
  open.value = false
  emit('awarded')
}
const validate = () => needs({ courseId: form.courseId, reason: form.reason, ...(course.value?.expires ? { expiresOn: form.expiresOn } : {}) })
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('training.award-form.title', { name })"
    :description="t('training.award-form.help')"
  >
    <template #body>
      <UForm
        id="training-award"
        class="space-y-4"
        :state="form"
        :validate="validate"
        novalidate
        @submit="award"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="courseId"
          :label="t('training.award-form.course')"
          required
        >
          <USelectMenu
            v-model="form.courseId"
            :items="courses"
            value-key="value"
          />
        </UFormField>
        <UFormField
          name="reason"
          :label="t('training.award-form.reason')"
          :help="t('training.award-form.reason-help')"
          required
        >
          <UTextarea
            v-model="form.reason"
            :rows="3"
            maxlength="500"
          />
        </UFormField>
        <UFormField
          v-if="course?.expires"
          name="expiresOn"
          :label="t('training.award-form.expires')"
          :help="t('training.award-form.expires-help')"
          required
        >
          <FieldDate v-model="form.expiresOn" />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          :label="t('core.form.cancel')"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="training-award"
          :label="t('training.award-form.submit')"
          :loading="busy"
        />
      </div>
    </template>
  </UModal>
</template>
