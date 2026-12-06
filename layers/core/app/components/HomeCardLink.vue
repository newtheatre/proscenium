<!-- What a home card says: one sentence, a line of explanation, anything it lists, and the way to the
     page where it is done. The default slot holds the list (`HomeCardList`); `#actions` a quieter button. -->
<script setup lang="ts">
defineProps<{ text: string, to: string, action: string, description?: string, icon?: string, warning?: boolean }>()
</script>

<template>
  <div class="space-y-3">
    <div class="flex items-start gap-2">
      <UIcon
        v-if="icon"
        :name="icon"
        class="mt-0.5 size-5 shrink-0"
        :class="warning ? 'text-warning' : 'text-primary'"
      />
      <div>
        <p class="font-medium">
          {{ text }}
        </p>
        <p
          v-if="description"
          class="text-sm text-muted"
        >
          {{ description }}
        </p>
      </div>
    </div>
    <slot />
    <div class="flex flex-wrap gap-2">
      <UButton
        :to="to"
        :label="action"
        color="neutral"
        variant="outline"
        trailing-icon="i-lucide-arrow-right"
      />
      <slot name="actions" />
    </div>
  </div>
</template>
