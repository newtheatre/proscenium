<!-- A performance's or a lesson's video (C-64, VL3 and VL4), shared by every module that plays one.
     It takes a resolved source, never a stored address. A notice over our own poster names the host
     until Play is pressed; then a sandboxed frame loads that never autoplays. "Watch on" is always beneath. -->
<script setup lang="ts">
import { playerUrl, watchUrl, type VideoSource } from '../../shared/video'

const props = withDefaults(defineProps<{
  source: VideoSource
  /** The frame's title, such as "Video: Hamlet, Friday 4 December". */
  title: string
  /** An image served by us, under the notice. */
  poster?: string | null
  /** False where the host is switched off: only the Watch on link shows. */
  playable?: boolean
}>(), { poster: null, playable: true })

const { t } = useT()
const hostName = computed(() => t(`core.video.hosts.${props.source.host}`))
const player = computed(() => playerUrl(props.source))
const watch = computed(() => watchUrl(props.source))
const { playing, remember, play } = useVideoPlay(() => props.source.host)
</script>

<template>
  <div class="space-y-2">
    <div
      v-if="playable && player"
      class="relative aspect-video overflow-hidden rounded-md bg-elevated"
    >
      <iframe
        v-if="playing"
        :src="player"
        :title="title"
        class="absolute inset-0 size-full border-0"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
        referrerpolicy="strict-origin"
        allow="fullscreen; picture-in-picture; encrypted-media"
        allowfullscreen
        loading="lazy"
      />
      <template v-else>
        <img
          v-if="poster"
          :src="poster"
          alt=""
          class="absolute inset-0 size-full object-cover opacity-40"
        >
        <div class="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center">
          <UButton
            icon="i-lucide-play"
            size="xl"
            :label="t('core.video.play')"
            :aria-label="t('core.video.play-named', { title })"
            @click="play"
          />
          <p class="max-w-sm text-sm text-highlighted">
            {{ t('core.video.notice', { host: hostName }) }}
          </p>
          <UCheckbox
            v-model="remember"
            :label="t('core.video.remember', { host: hostName })"
          />
        </div>
      </template>
    </div>
    <ULink
      v-if="watch"
      :to="watch"
      target="_blank"
      rel="noopener noreferrer"
      class="inline-flex items-center gap-1 text-sm"
    >
      {{ t('core.video.watch-on', { host: hostName }) }}
      <UIcon
        name="i-lucide-external-link"
        class="size-4"
      />
    </ULink>
  </div>
</template>
