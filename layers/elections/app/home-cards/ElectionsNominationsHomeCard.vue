<!-- An officials' console home card (EL-34): how many wait on this person, and the elections list that leads to them. -->
<script setup lang="ts">
const props = defineProps<{ count?: number }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('elections.home.nominations', { count: props.count ?? 0 }) }}
    </p>
    <UButton
      to="/console/elections"
      :label="t('elections.home.nominations-action')"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
