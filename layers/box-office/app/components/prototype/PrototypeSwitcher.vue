<!-- PROTOTYPE: floating bar that cycles `?variant=` with its arrows or the keyboard's left and right. -->
<script setup lang="ts">
const props = defineProps<{ variants: { key: string, name: string }[] }>()
const route = useRoute()
const router = useRouter()
const current = computed(() => (route.query.variant as string | undefined) ?? props.variants[0]!.key)
const index = computed(() => Math.max(0, props.variants.findIndex(v => v.key === current.value)))
function go(step: number) {
  const next = props.variants[(index.value + step + props.variants.length) % props.variants.length]!
  void router.replace({ query: { ...route.query, variant: next.key } })
}
function onKey(ev: KeyboardEvent) {
  const el = ev.target as HTMLElement | null
  if (el?.closest('input, textarea, [contenteditable], [role="dialog"]')) return
  if (ev.key === 'ArrowLeft') go(-1)
  if (ev.key === 'ArrowRight') go(1)
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-inverted px-2 py-1.5 text-inverted shadow-xl ring-4 ring-warning/70">
    <UButton
      icon="i-lucide-chevron-left"
      variant="ghost"
      color="neutral"
      class="text-inverted hover:bg-white/10"
      aria-label="Previous variant"
      @click="go(-1)"
    />
    <span class="min-w-48 text-center text-sm font-medium tabular-nums">
      {{ variants[index]!.key }} ({{ variants[index]!.name }}) · {{ index + 1 }}/{{ variants.length }}
    </span>
    <UButton
      icon="i-lucide-chevron-right"
      variant="ghost"
      color="neutral"
      class="text-inverted hover:bg-white/10"
      aria-label="Next variant"
      @click="go(1)"
    />
  </div>
</template>
