<!-- The builder's problems, behind one button that says how many there are: each goes to the place
     it is about. Errors stop publishing; warnings do not. -->
<script setup lang="ts">
const { t } = useT()
const screen = useFormsScreen()
const { builder, problems, errors } = screen
</script>

<template>
  <UPopover :ui="{ content: 'w-96 max-w-[90vw]' }">
    <UButton
      :label="t('forms.screens.problems.button', { count: problems.length })"
      :icon="errors ? 'i-lucide-circle-alert' : problems.length ? 'i-lucide-triangle-alert' : 'i-lucide-circle-check'"
      :color="errors ? 'error' : problems.length ? 'warning' : 'neutral'"
      variant="subtle"
    />
    <template #content>
      <div class="max-h-96 overflow-y-auto p-2">
        <p
          v-if="!problems.length"
          class="p-2 text-sm text-muted"
        >
          {{ t('forms.screens.problems.none') }}
        </p>
        <p
          v-else
          class="px-2 pb-1 pt-2 text-xs text-muted"
        >
          {{ t('forms.screens.problems.help') }}
        </p>
        <button
          v-for="(p, i) in problems"
          :key="i"
          type="button"
          class="flex w-full items-start gap-2 rounded-md p-2 text-left text-sm hover:bg-elevated"
          @click="screen.goTo(p.at)"
        >
          <UIcon
            :name="p.level === 'error' ? 'i-lucide-circle-alert' : 'i-lucide-triangle-alert'"
            class="mt-0.5 shrink-0"
            :class="p.level === 'error' ? 'text-error' : 'text-warning'"
          />
          <span><span class="font-medium">{{ screen.problemName(p.at) }}</span><br>{{ formsProblemWords(builder.definition.value, p, t) }}</span>
        </button>
      </div>
    </template>
  </UPopover>
</template>
