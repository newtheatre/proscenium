<!-- The production page's livestreams and recordings (C-64): one player for each date whose video
     the server shows now (VL2), behind core's click-to-play notice (VL4). -->
<script setup lang="ts">
interface Video { host: 'youtube' | 'vimeo' | 'stream', videoId: string, kind: 'live' | 'recording', playable: boolean }
interface Dated { id: string, startsAt: number, video?: Video | null }

const props = defineProps<{ performances: Dated[], title: string, poster: string | null }>()
const { t } = useT()
const { dayNamed } = useDates()
const shown = computed(() => props.performances.filter(p => p.video))
</script>

<template>
  <section
    v-if="shown.length"
    aria-labelledby="videos-heading"
    class="space-y-4"
  >
    <h2
      id="videos-heading"
      class="text-lg font-semibold text-highlighted"
    >
      {{ t('public-site.production.watch') }}
    </h2>
    <div
      v-for="p in shown"
      :key="p.id"
      class="space-y-2"
    >
      <p class="text-sm font-medium">
        {{ t(`public-site.production.watch-${p.video!.kind}`, { date: dayNamed(p.startsAt) }) }}
      </p>
      <VideoPlayer
        :source="p.video!"
        :playable="p.video!.playable"
        :poster="poster"
        :title="t('core.video.title', { production: title, date: dayNamed(p.startsAt) })"
      />
    </div>
  </section>
</template>
