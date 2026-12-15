<!-- The notes above a festival's public pages: "Not public yet" for a previewer (TT-1), and the
     theatre's time zone once, when the browser's own differs (TT-8). -->
<script setup lang="ts">
const props = defineProps<{ preview: boolean, timeZone: string }>()
const { t } = useT()
const differs = ref(false)
onMounted(() => { differs.value = Intl.DateTimeFormat().resolvedOptions().timeZone !== props.timeZone })
</script>

<template>
  <div
    v-if="preview || differs"
    class="mb-6 space-y-3"
  >
    <UAlert
      v-if="preview"
      color="warning"
      variant="subtle"
      icon="i-lucide-eye"
      :title="t('festival.public.preview.title')"
      :description="t('festival.public.preview.description')"
    />
    <p
      v-if="differs"
      class="text-sm text-muted"
    >
      {{ t('core.dates.zone', { zone: timeZone }) }}
    </p>
  </div>
</template>
