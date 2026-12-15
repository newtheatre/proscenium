<!-- The content checks as a strip (S2): each failure says what is wrong and moves to its field. -->
<script setup lang="ts">
defineProps<{ problems: string[], checked: boolean }>()
const emit = defineEmits<{ focus: [problem: string] }>()
const { t } = useT()
</script>

<template>
  <div
    role="status"
    aria-live="polite"
  >
    <p
      v-if="checked && !problems.length"
      class="flex items-center gap-2 text-sm text-success"
    >
      <UIcon
        name="i-lucide-circle-check"
        class="size-4 shrink-0"
      />
      {{ t('communications.editor.checks-pass') }}
    </p>
    <ul
      v-else-if="problems.length"
      id="notice-checks"
      class="space-y-1"
    >
      <li
        v-for="p in problems"
        :key="p"
      >
        <UButton
          variant="link"
          color="error"
          icon="i-lucide-circle-alert"
          class="p-0 text-start"
          :label="t(`communications.problems.${p}`)"
          @click="emit('focus', p)"
        />
      </li>
    </ul>
  </div>
</template>
