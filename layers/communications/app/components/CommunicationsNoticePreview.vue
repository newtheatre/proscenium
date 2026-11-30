<!-- S2's preview: what core will send, as an email, as plain text and as an inbox item, in a light
     or a dark mail client. The email is drawn in a sandboxed frame, so nothing in it can run. -->
<script setup lang="ts">
import type { NoticePreview } from '../../shared/views'

const props = defineProps<{ preview: NoticePreview | null, inbox?: boolean }>()
const { t } = useT()
const view = ref<'email' | 'text' | 'inbox'>('email')
const dark = ref(false)
const views = computed(() => [
  { value: 'email', label: t('communications.preview.email') },
  { value: 'text', label: t('communications.preview.text') },
  ...(props.inbox ? [{ value: 'inbox', label: t('communications.preview.inbox') }] : []),
])
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <UTabs
        v-model="view"
        :items="views"
        :content="false"
        variant="link"
        size="sm"
      />
      <USwitch
        v-if="view === 'email'"
        v-model="dark"
        :label="t('communications.preview.dark')"
      />
    </div>
    <p
      v-if="preview"
      class="text-sm"
    >
      <span class="text-muted">{{ t('communications.preview.subject') }}</span>
      <span class="ml-2 font-medium">{{ preview.subject || t('communications.preview.no-subject') }}</span>
    </p>
    <iframe
      v-if="preview && view === 'email'"
      :srcdoc="preview.html"
      sandbox=""
      :title="t('communications.preview.frame')"
      class="h-128 w-full rounded-md border border-default bg-white"
      :style="{ colorScheme: dark ? 'dark' : 'light' }"
    />
    <pre
      v-else-if="preview && view === 'text'"
      class="max-h-128 overflow-auto rounded-md border border-default p-4 text-sm whitespace-pre-wrap"
    >{{ preview.text }}</pre>
    <div
      v-else-if="preview"
      class="rounded-md border border-default p-4"
    >
      <p class="font-medium">
        {{ preview.subject }}
      </p>
      <p class="mt-1 text-sm whitespace-pre-line text-muted">
        {{ preview.inbox }}
      </p>
    </div>
    <p
      v-else
      class="text-sm text-muted"
    >
      {{ t('communications.preview.waiting') }}
    </p>
  </div>
</template>
