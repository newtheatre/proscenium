<!-- A performance's livestream or recording (C-64): its address, from a host switched on in the
     programme settings, and its kind. A live one shows from doors to the end, a recording after. -->
<script setup lang="ts">
import { z } from 'zod'
import { parseVideo, VIDEO_KINDS } from '../../shared/video'

const props = defineProps<{ performance: { id: string, startsAt: number, videoUrl: string | null, videoKind: 'live' | 'recording' | null } | null }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const dates = useDates()
const state = reactive({ videoUrl: '', videoKind: 'live' as 'live' | 'recording' })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const videoForm = useFormRef('videoForm')
const schema = z.object({
  videoUrl: z.string().trim().refine(v => !!parseVideo(v), t('core.performance.video-host')),
  videoKind: z.enum(VIDEO_KINDS),
})
const kinds = computed(() => [{ value: 'live', label: t('core.video.live') }, { value: 'recording', label: t('core.video.recording') }])

watch(() => props.performance, (p) => {
  state.videoUrl = p?.videoUrl ?? ''
  state.videoKind = p?.videoKind ?? (p && p.startsAt < Date.now() ? 'recording' : 'live')
  refusal.value = null
}, { immediate: true })

async function send(body: { videoUrl: string | null, videoKind: 'live' | 'recording' | null }, done: string) {
  refusal.value = null
  try {
    await $api(`/api/core/performances/${props.performance!.id}/video`, { method: 'PUT', body })
    toast.add({ title: t(done), color: 'success' })
    open.value = false
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    videoForm.value?.setErrors(fieldErrors(refusal.value))
  }
}
const save = () => send({ videoUrl: state.videoUrl.trim(), videoKind: state.videoKind }, 'core.video.saved')
const remove = () => send({ videoUrl: null, videoKind: null }, 'core.video.removed')
</script>

<template>
  <UModal
    v-model:open="open"
    :title="performance ? `${t('core.video.dialog-title')}, ${dates.dayNamed(performance.startsAt)} ${dates.time(performance.startsAt)}` : t('core.video.dialog-title')"
    :description="t('core.video.dialog-description')"
  >
    <template #body>
      <UForm
        ref="videoForm"
        :state="state"
        :schema="schema"
        novalidate
        class="space-y-4"
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="videoUrl"
          :label="t('core.video.address')"
          :help="t('core.video.address-help')"
          required
        >
          <UInput
            v-model="state.videoUrl"
            type="url"
            maxlength="500"
            placeholder="https://"
          />
        </UFormField>
        <UFormField
          name="videoKind"
          :label="t('core.video.kind')"
        >
          <URadioGroup
            v-model="state.videoKind"
            :items="kinds"
            orientation="horizontal"
          />
        </UFormField>
        <div class="flex flex-wrap gap-2">
          <UButton
            type="submit"
            :label="t('core.video.save')"
            :loading="videoForm?.loading"
          />
          <UButton
            v-if="performance?.videoUrl"
            :label="t('core.video.remove')"
            color="error"
            variant="ghost"
            loading-auto
            @click="remove"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
