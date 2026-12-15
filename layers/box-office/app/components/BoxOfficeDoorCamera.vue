<!-- The live door's camera: the picture, the frame to hold a code in, and the result banner over it,
     which springs in so a second ticket like the first still looks new. Each code read is emitted. -->
<script setup lang="ts">
import type { DoorShown, DoorTone } from '../composables/useBoxOfficeDoorWords'

const props = defineProps<{ shown: DoorShown | null, running: boolean }>()
const emit = defineEmits<{ code: [code: string] }>()
/** What stops the camera, if anything: the screen lays out its buttons without one. */
const problem = defineModel<string | null>('problem', { default: null })
const { t } = useT()

// The banner's colours: strong enough to read across a foyer, with text that passes contrast on each.
const BANNER: Record<DoorTone, string> = { success: 'bg-success text-inverted', warning: 'bg-warning text-inverted', info: 'bg-info text-inverted', error: 'bg-error text-inverted' }
const FRAME: Record<DoorTone, string> = { success: 'border-success', warning: 'border-warning', info: 'border-info', error: 'border-error' }

const video = ref<HTMLVideoElement | null>(null)
const camera = useCodeCamera(video, toRef(props, 'running'), (code) => {
  emit('code', code)
  return undefined
})
const starting = camera.starting
watch(camera.problem, (now) => {
  problem.value = now
}, { immediate: true })
</script>

<template>
  <!-- With no camera there is nothing to frame: the area collapses to the result and the warning. -->
  <section
    class="flex"
    :class="problem ? 'flex-col gap-3' : 'relative min-h-[55vh] flex-1 items-center justify-center overflow-hidden rounded-lg bg-black lg:min-h-[70vh]'"
    :aria-label="t('core.scan.camera')"
  >
    <video
      v-show="running && !problem"
      ref="video"
      class="absolute inset-0 size-full object-cover"
      muted
      playsinline
      :aria-label="t('core.scan.camera')"
    />
    <div
      v-if="running && !problem"
      class="pointer-events-none relative aspect-square w-3/5 max-w-80 rounded-2xl border-4"
      :class="shown ? FRAME[shown.tone] : 'border-white/80'"
      aria-hidden="true"
    />
    <p
      v-if="starting"
      class="absolute inset-x-0 bottom-1/4 text-center text-sm text-white"
    >
      {{ t('core.scan.starting') }}
    </p>
    <p
      v-if="!running && !problem"
      class="text-lg text-white"
    >
      {{ t('box-office.live-door.paused') }}
    </p>
    <UAlert
      v-if="problem"
      class="order-last"
      color="warning"
      icon="i-lucide-camera-off"
      role="alert"
      :title="t(`core.scan.problem.${problem}`)"
      :description="t('core.scan.problem.type-below')"
    />
    <div
      role="status"
      aria-live="polite"
      :class="problem ? undefined : 'absolute inset-x-3 top-3'"
    >
      <div
        v-if="shown"
        :key="shown.at"
        class="door-result-in flex items-center gap-3 rounded-xl p-4 shadow-lg"
        :class="BANNER[shown.tone]"
      >
        <UIcon
          :name="shown.icon"
          class="size-9 shrink-0"
        />
        <span class="flex flex-col">
          <strong class="text-2xl">{{ shown.headline }}</strong>
          <span class="text-base">{{ shown.line }}</span>
        </span>
      </div>
      <p
        v-else-if="running && !problem"
        class="rounded-lg bg-black/60 p-3 text-center text-white"
      >
        {{ t('box-office.live-door.ready') }}
      </p>
    </div>
  </section>
</template>

<style>
@keyframes door-result-in {
  0% { transform: scale(0.9); opacity: 0.3; }
  60% { transform: scale(1.03); opacity: 1; }
  100% { transform: scale(1); }
}
@media (prefers-reduced-motion: no-preference) {
  .door-result-in { animation: door-result-in 350ms ease-out; }
}
</style>
