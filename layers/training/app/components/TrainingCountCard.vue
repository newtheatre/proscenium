<!-- What a console home card from Training says: one line of how many, and the screen that deals with them. -->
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
