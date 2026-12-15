<!-- One section of M10 (TR-40, TR-41): its text with its images, a video at its own address or one
     uploaded to Stream (played with this viewer's token, VD4) with the caption note, or a link into a
     practice scenario. A video or practice that cannot be used now says so, and the section can still be passed. -->
<script setup lang="ts">
import type { Section } from '../../server/lessons'
import type { LessonImages } from '../../server/lesson-images'
import type { LessonVideos } from '../../server/videos'
import { bodyPieces } from '../../shared/lesson-images'

const props = defineProps<{ section: Section, images: LessonImages, videos: LessonVideos }>()
const { t } = useT()
const route = useRoute()
const { data: practice } = usePracticeList()
const scenario = computed(() => practice.value?.scenarios.find(s => s.id === props.section.scenarioId))
const practiceOpen = computed(() => !!practice.value?.enabled && !!scenario.value && !scenario.value.unavailable)
const pieces = computed(() => bodyPieces(props.section.body))
const uploaded = computed(() => props.section.videoId ? props.videos[props.section.videoId] : undefined)
// Removed (VD8), still on its way in K10's preview, or not playable now (VD5).
const videoSays = computed(() => {
  const status = uploaded.value?.status
  if (status === 'deleted') return 'training.lesson.video-removed'
  return status === 'uploading' || status === 'processing' ? 'training.lesson.video-processing' : 'training.lesson.video-unavailable'
})
const practiceTo = computed(() => `/practice/${encodeURIComponent(props.section.scenarioId ?? '')}?from=${encodeURIComponent(route.fullPath)}`)
</script>

<template>
  <div class="space-y-4">
    <template
      v-for="(piece, i) in pieces"
      :key="i"
    >
      <MarkdownText
        v-if="piece.kind === 'text'"
        :text="piece.text"
      />
      <img
        v-else-if="images[piece.fileId]"
        :src="images[piece.fileId]!.url"
        :alt="images[piece.fileId]!.alt"
        class="w-full rounded-md"
        loading="lazy"
      >
    </template>
    <div
      v-if="section.videoId"
      class="space-y-2"
    >
      <VideoPlayer
        v-if="uploaded?.signedToken"
        :source="{ host: 'stream', signedToken: uploaded.signedToken }"
        :title="section.title"
        playable
      />
      <UAlert
        v-else
        color="neutral"
        variant="subtle"
        icon="i-lucide-video-off"
        :title="t(videoSays)"
      />
      <p
        v-if="section.videoCaptionNote"
        class="text-sm text-muted"
      >
        {{ section.videoCaptionNote }}
      </p>
    </div>
    <div
      v-else-if="section.videoUrl"
      class="space-y-2"
    >
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-play"
        :href="section.videoUrl"
        target="_blank"
        rel="noopener"
        :label="t('training.lesson.watch')"
      />
      <p
        v-if="section.videoCaptionNote"
        class="text-sm text-muted"
      >
        {{ section.videoCaptionNote }}
      </p>
    </div>
    <template v-if="section.kind === 'practice'">
      <UButton
        v-if="practiceOpen"
        color="neutral"
        variant="outline"
        icon="i-lucide-monitor-play"
        :to="practiceTo"
        :label="t('training.lesson.try-practice', { scenario: t(scenario!.label) })"
      />
      <UAlert
        v-else-if="practice"
        color="neutral"
        variant="subtle"
        icon="i-lucide-info"
        :title="t('training.lesson.practice-unavailable')"
      />
    </template>
  </div>
</template>
