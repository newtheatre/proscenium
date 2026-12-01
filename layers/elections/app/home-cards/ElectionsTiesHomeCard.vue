<!-- Officials' "Ties to resolve" card (EL-34, C5): contests whose count waits for a lot, and where to draw it. -->
<script setup lang="ts">
const props = defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('elections.home.ties', { count: props.count ?? 0 }) }}
    </p>
    <p class="text-sm text-muted">
      {{ t('elections.home.ties-help') }}
    </p>
    <UButton
      to="/console/elections"
      :label="t('elections.home.ties-action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
