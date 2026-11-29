<!-- A motion on the ballot paper: yes, no or abstain, or nothing at all to skip it. -->
<script setup lang="ts">
import type { PaperContest } from '../../shared/views'

defineProps<{ contest: PaperContest }>()
const answer = defineModel<string[]>({ required: true })

const { t } = useT()
const items = computed(() => (['yes', 'no', 'abstain'] as const).map(a => ({ value: a as string, label: t(`elections.ballot.answers.${a}`) })))
const picked = computed({ get: () => answer.value[0], set: (v: string | undefined) => { answer.value = v ? [v] : [] } })
</script>

<template>
  <div class="space-y-4">
    <MarkdownText
      v-if="contest.motionText"
      :text="contest.motionText"
    />
    <URadioGroup
      v-model="picked"
      :legend="t('elections.ballot.your-answer')"
      :items="items"
    />
    <UButton
      v-if="picked"
      color="neutral"
      variant="link"
      :label="t('elections.ballot.clear')"
      @click="picked = undefined"
    />
  </div>
</template>
