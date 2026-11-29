<!-- What each of Governance's console home cards shows: one sentence and the way to its page. -->
<script setup lang="ts">
defineProps<{ text: string, to: string, action: string }>()
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ text }}
    </p>
    <UButton
      :to="to"
      :label="action"
      color="neutral"
      variant="outline"
      trailing-icon="i-lucide-arrow-right"
    />
  </div>
</template>
