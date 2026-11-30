<!-- One section of M10 (TR-40, TR-41): its text with its images, a video at its own address with the
     caption note, or a link into a practice scenario. A practice that is not open to the person can still be passed. -->
<script setup lang="ts">
import type { Section } from '../../server/lessons'
import type { LessonImages } from '../../server/lesson-images'
import { bodyPieces } from '../../shared/lesson-images'

const props = defineProps<{ section: Section, images: LessonImages }>()
const { t } = useT()
const route = useRoute()
const { data: practice } = usePracticeList()
const scenario = computed(() => practice.value?.scenarios.find(s => s.id === props.section.scenarioId))
const practiceOpen = computed(() => !!practice.value?.enabled && !!scenario.value && !scenario.value.unavailable)
const pieces = computed(() => bodyPieces(props.section.body))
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
      v-if="section.videoUrl"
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
