<!-- A notice's saved words, as core renders them: the Content tab, and a draft seen by a reader. -->
<script setup lang="ts">
import type { NoticePreview } from '../../shared/views'

const props = defineProps<{ campaignId: string, inbox?: boolean }>()
const { data } = await useAPI<NoticePreview>(() => `/api/communications/campaigns/${props.campaignId}/preview`, { key: `communications:content:${props.campaignId}` })
</script>

<template>
  <CommunicationsNoticePreview
    :preview="data ?? null"
    :inbox="inbox"
  />
</template>
