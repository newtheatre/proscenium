<!-- The person's answer to one call (rule A1): Seen in one tap with Undo, or Can't make it with a note.
     A call that has ended or been cancelled takes no answer. Each control is at least 44 pixels high. -->
<script setup lang="ts">
import type { MyCall } from '../../shared/mine'

const props = defineProps<{ call: MyCall, mine: ReturnType<typeof useMyRehearsals>, /** Seen as an outline button, for a list where every row offers it. */ quiet?: boolean }>()
const { t } = useT()
const asking = ref(false)
const open = computed(() => props.call.state === 'published')
</script>

<template>
  <div
    v-if="open"
    class="flex flex-wrap gap-2"
  >
    <UButton
      v-if="props.call.response !== 'seen'"
      icon="i-lucide-check"
      :label="t('rehearsals.mine.seen')"
      :color="quiet ? 'neutral' : 'primary'"
      :variant="quiet ? 'outline' : 'solid'"
      class="min-h-11"
      @click="props.mine.seen(props.call)"
    />
    <UButton
      v-if="props.call.response !== 'cannot'"
      color="neutral"
      variant="outline"
      icon="i-lucide-calendar-x"
      :label="t('rehearsals.mine.cannot')"
      class="min-h-11"
      @click="asking = true"
    />
    <RehearsalsCannotDialog
      v-model:open="asking"
      :call-name="props.mine.name(props.call)"
      :send="note => props.mine.cannot(props.call, note)"
    />
  </div>
</template>
