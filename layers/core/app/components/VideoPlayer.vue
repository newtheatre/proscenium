<!-- A livestream or recording (C-64, VL3, VL4): nothing is fetched from the host until the person
     presses Play on a notice naming it; "Remember" keeps that choice in this browser only. The frame
     is sandboxed, titled and never autoplays, and a Watch on link sits beneath it always. -->
<script setup lang="ts">
import { playerUrl, type VideoHost } from '../../shared/video'

const props = defineProps<{ host: VideoHost, videoId: string, watchUrl: string, title: string, /** False where the host is switched off: only the link shows. */ playable: boolean }>()
const { t } = useT()
const KEY = `proscenium.video.allow.${props.host}`
const playing = ref(false)
const remember = ref(false)
const hostName = computed(() => t(`core.video.hosts.${props.host}`))
const src = computed(() => playerUrl({ host: props.host, videoId: props.videoId }))

onMounted(() => {
  try {
    if (localStorage.getItem(KEY) === 'yes') playing.value = true
  }
  catch { /* storage off: ask each time */ }
})
function play() {
  if (remember.value) {
    try {
      localStorage.setItem(KEY, 'yes')
    }
    catch { /* storage off: the choice lasts this visit */ }
  }
  playing.value = true
}
</script>

<template>
  <div class="space-y-2">
    <div
      v-if="playable"
      class="aspect-video w-full overflow-hidden rounded-md border border-default bg-elevated"
    >
      <iframe
        v-if="playing"
        :src="src"
        :title="title"
        class="size-full"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
        referrerpolicy="strict-origin"
        allow="fullscreen; picture-in-picture"
        allowfullscreen
      />
      <div
        v-else
        class="flex size-full flex-col items-center justify-center gap-3 p-4 text-center"
      >
        <p class="text-sm text-muted">
          {{ t('core.video.notice', { host: hostName }) }}
        </p>
        <UButton
          :label="t('core.video.play')"
          :aria-label="t('core.video.play-named', { title })"
          icon="i-lucide-play"
          size="lg"
          @click="play"
        />
        <UCheckbox
          v-model="remember"
          :label="t('core.video.remember', { host: hostName })"
        />
      </div>
    </div>
    <ULink
      :to="watchUrl"
      target="_blank"
      rel="noopener"
      class="inline-flex items-center gap-1 text-sm"
    >
      {{ t('core.video.watch-on', { host: hostName }) }}
      <UIcon
        name="i-lucide-external-link"
        class="size-4"
        aria-hidden="true"
      />
    </ULink>
  </div>
</template>
