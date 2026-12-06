<!-- My membership's Join dialogue: says what is being joined and holds the same join form as the
     scheme's join page, submitted by the dialogue's own button. -->
<script setup lang="ts">
import type { OfferedScheme } from '../utils/membership-join'

defineProps<{ scheme: OfferedScheme | null }>()
const emit = defineEmits<{ close: [], applied: [] }>()
const { t } = useT()
const joinForm = useTemplateRef('joinForm')
</script>

<template>
  <UModal
    :open="!!scheme"
    :title="scheme ? t('membership.screens.mine.join-confirm-title', { scheme: scheme.name }) : ''"
    @update:open="v => { if (!v) emit('close') }"
  >
    <template
      v-if="scheme?.summary"
      #description
    >
      <MarkdownText
        :text="scheme.summary"
        inline
      />
    </template>
    <template #body>
      <MembershipJoinForm
        v-if="scheme"
        ref="joinForm"
        :scheme="scheme"
        form-id="membership-join"
        @applied="emit('applied')"
      />
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="membership-join"
        :loading="joinForm?.loading"
        :label="scheme ? t('membership.screens.mine.join-confirm', { scheme: scheme.name }) : ''"
      />
    </template>
  </UModal>
</template>
