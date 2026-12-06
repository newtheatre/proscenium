<!-- Notifications (FH-6): a switch for each optional kind of message on the sides the person has,
     such as cover requests and night reports. A switch covers email and the inbox together. Messages
     about the person's own bookings, shifts and account are not listed, because they always come.
     A kind that may wait for a round-up also offers how often it is emailed (C-33). -->
<script setup lang="ts">
type Often = 'immediate' | 'daily' | 'weekly'
interface Topic { id: string, module: string, side: 'audience' | 'members', on: boolean, digestible: boolean, digest: Often }

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<{ topics: Topic[] }>('/api/core/me/notifications', { key: 'core:my-notifications' })

// A topic's words: <module>.notification-topics.<name>.label and .description.
const words = (topic: Topic, part: 'label' | 'description') => t(`${topic.module}.notification-topics.${topic.id.slice(topic.module.length + 1)}.${part}`)

// The answer is shallow, so a change replaces the topic rather than writing into it.
function update(id: string, change: Partial<Topic>) {
  if (data.value) data.value = { topics: data.value.topics.map(x => x.id === id ? { ...x, ...change } : x) }
}

const busy = ref<string | null>(null)
async function toggle(topic: Topic, on: boolean) {
  busy.value = topic.id
  try {
    await $api(`/api/core/me/notifications/${topic.id}` as '/api/core/me/notifications/:topic', { method: 'PUT', body: { on } })
    update(topic.id, { on })
    toast.add({ title: t(on ? 'core.me.notifications.now-on' : 'core.me.notifications.now-off', { topic: words(topic, 'label') }), color: 'success' })
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
  finally {
    busy.value = null
  }
}

const oftens = computed(() => (['immediate', 'daily', 'weekly'] as const).map(value => ({ value, label: t(`core.me.notifications.often.${value}`) })))
async function setOften(topic: Topic, digest: Often) {
  busy.value = topic.id
  try {
    await $api(`/api/core/me/notifications/${topic.id}` as '/api/core/me/notifications/:topic', { method: 'PUT', body: { on: topic.on, digest } })
    update(topic.id, { digest })
    toast.add({ title: t(`core.me.notifications.often-saved.${digest}`, { topic: words(topic, 'label') }), color: 'success' })
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
  finally {
    busy.value = null
  }
}
</script>

<template>
  <PageFrame
    :title="t('core.me.notifications.title')"
    :description="t('core.me.notifications.intro')"
    :trail="[{ label: t('core.account.title'), to: '/account' }]"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.topics.length"
        icon="i-lucide-bell"
        :title="t('core.me.notifications.none')"
        :description="t('core.me.notifications.none-help')"
      />
      <RecordList
        v-else
        :label="t('core.me.notifications.title')"
      >
        <RecordListItem
          v-for="topic in data.topics"
          :key="topic.id"
          icon="i-lucide-bell"
          :name="words(topic, 'label')"
          :description="words(topic, 'description')"
        >
          <USelect
            v-if="topic.digestible && topic.on"
            :model-value="topic.digest"
            :items="oftens"
            size="sm"
            class="w-36"
            :disabled="busy !== null"
            :aria-label="t('core.me.notifications.often-for', { topic: words(topic, 'label') })"
            @update:model-value="setOften(topic, $event as Often)"
          />
          <USwitch
            :model-value="topic.on"
            :loading="busy === topic.id"
            :disabled="busy !== null && busy !== topic.id"
            :aria-label="words(topic, 'label')"
            @update:model-value="toggle(topic, $event)"
          />
        </RecordListItem>
      </RecordList>
    </DataBoundary>
  </PageFrame>
</template>
