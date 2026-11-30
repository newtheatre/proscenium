<!-- The video part of K10's section dialogue: a video's address, or a video uploaded to the theatre's
     Stream (VD1) with its state as Stream reports it (VD2), and where its captions are. Without the
     Stream account and token, a line points to Training's Videos settings instead (VD5). -->
<script setup lang="ts">
import type { LessonVideos } from '../../server/videos'

const props = defineProps<{ uploads: boolean, videos: LessonVideos, send: (file: File, progress: (share: number) => void) => Promise<string> }>()
const videoUrl = defineModel<string>('videoUrl', { required: true })
const videoId = defineModel<string | null>('videoId', { required: true })
const captionNote = defineModel<string>('captionNote', { required: true })
const { t } = useT()
const { toRefusal } = useRefusal()
const file = ref<File | null>(null)
const sending = ref(false)
const sent = ref(0)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
// Stream refused the file itself, after the address was made.
const failed = ref(false)
const video = computed(() => videoId.value ? props.videos[videoId.value] : undefined)
const TONES = { uploading: 'info', processing: 'info', ready: 'success', failed: 'danger', deleted: 'neutral' } as const

async function uploadChosen() {
  if (!file.value) return
  refusal.value = null
  failed.value = false
  sending.value = true
  try {
    sent.value = 0
    videoId.value = await props.send(file.value, (share) => { sent.value = share })
    videoUrl.value = ''
    file.value = null
  }
  catch (e) {
    if (e instanceof Error && e.message === 'upload') failed.value = true
    else refusal.value = toRefusal(e)
  }
  finally {
    sending.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <RefusalNotice :refusal="refusal" />
    <UAlert
      v-if="failed"
      color="error"
      variant="subtle"
      icon="i-lucide-octagon-alert"
      :title="t('training.lesson-editor.video-upload.failed')"
    />
    <UFormField
      v-if="videoId"
      name="videoId"
      :label="t('training.lesson-editor.video-upload.label')"
      :help="video?.status === 'failed' ? t('training.lesson-editor.video-upload.failed-help') : t(`training.lesson-editor.video-upload.says.${video?.status ?? 'processing'}`)"
    >
      <div class="flex flex-wrap items-center gap-2">
        <StatusBadge
          :tone="TONES[video?.status ?? 'processing']"
          :label="t(`training.video-states.${video?.status ?? 'processing'}`)"
        />
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-x"
          :label="t('training.lesson-editor.video-upload.remove')"
          @click="videoId = null"
        />
      </div>
    </UFormField>
    <template v-else>
      <UFormField
        name="videoUrl"
        :label="t('training.lesson-editor.video')"
        :help="t('training.lesson-editor.video-help')"
      >
        <UInput
          v-model="videoUrl"
          type="url"
          inputmode="url"
          placeholder="https://"
        />
      </UFormField>
      <UFormField
        v-if="uploads && !videoUrl.trim()"
        name="upload"
        :label="t('training.lesson-editor.video-upload.choose')"
        :help="t('training.lesson-editor.video-upload.help')"
      >
        <div class="space-y-2">
          <UFileUpload
            v-model="file"
            accept="video/*"
            :label="t('training.lesson-editor.video-upload.drop')"
          />
          <UProgress
            v-if="sending"
            :model-value="Math.round(sent * 100)"
            :aria-label="t('training.lesson-editor.video-upload.sending')"
          />
          <UButton
            icon="i-lucide-upload"
            :label="t('training.lesson-editor.video-upload.send')"
            :loading="sending"
            :disabled="!file"
            @click="uploadChosen"
          />
        </div>
      </UFormField>
      <p
        v-else-if="!uploads"
        class="text-sm text-muted"
      >
        {{ t('training.lesson-editor.video-upload.not-set-up') }}
        <ULink
          to="/admin/modules/training/videos"
          class="underline"
        >
          {{ t('training.lesson-editor.video-upload.settings') }}
        </ULink>
      </p>
    </template>
    <UFormField
      v-if="videoUrl.trim() || videoId"
      name="videoCaptionNote"
      :label="t('training.lesson-editor.caption-note')"
      :help="t('training.lesson-editor.caption-note-help')"
      required
    >
      <UInput
        v-model="captionNote"
        maxlength="200"
      />
    </UFormField>
  </div>
</template>
