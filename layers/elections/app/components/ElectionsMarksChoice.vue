<!-- A marks contest on the ballot paper: a tick for each candidate the voter chooses, at most the
     seats for first past the post and any number for approval voting. -->
<script setup lang="ts">
import type { PaperContest } from '../../shared/views'

const props = defineProps<{ contest: PaperContest }>()
const ticked = defineModel<string[]>({ required: true })

const { t } = useT()
const most = computed(() => marksAllowed(props.contest))
const full = computed(() => ticked.value.length >= most.value)
const items = computed(() => props.contest.options.map(id => ({
  value: id,
  label: id === 'ron' ? t('elections.ballot.ron-short') : props.contest.candidates.find(c => c.id === id)?.ballotName ?? id,
  disabled: full.value && !ticked.value.includes(id),
})))
</script>

<template>
  <UCheckboxGroup
    v-model="ticked"
    :legend="contest.method === 'plurality' ? t('elections.ballot.mark-up-to', { count: most }) : t('elections.ballot.mark-any')"
    :items="items"
  />
</template>
