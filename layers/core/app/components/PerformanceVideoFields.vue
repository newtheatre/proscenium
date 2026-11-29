<!-- The performance editor's video (C-64): a livestream or recording from a switched-on host, with
     its kind. Hidden behind a checkbox, as most performances have none; the server checks the host (VL1). -->
<script setup lang="ts">
const url = defineModel<string>('url', { required: true })
const kind = defineModel<'live' | 'recording' | null>('kind', { required: true })
const { t } = useT()
const shown = ref(!!url.value)
watch(shown, (on) => {
  if (on) return
  url.value = ''
  kind.value = null
})
const chosen = computed({ get: () => kind.value ?? undefined, set: (v: string | undefined) => { kind.value = v === 'live' || v === 'recording' ? v : null } })
const kinds = computed(() => [
  { value: 'live', label: t('core.video.field.live'), description: t('core.video.field.live-help') },
  { value: 'recording', label: t('core.video.field.recording'), description: t('core.video.field.recording-help') },
])
</script>

<template>
  <UFormField
    name="hasVideo"
    :help="t('core.video.field.has-video-help')"
  >
    <UCheckbox
      v-model="shown"
      :label="t('core.video.field.has-video')"
    />
  </UFormField>
  <template v-if="shown">
    <UFormField
      :label="t('core.video.field.url')"
      name="videoUrl"
      :help="t('core.video.field.url-help')"
      required
    >
      <UInput
        v-model="url"
        type="url"
        inputmode="url"
        placeholder="https://"
      />
    </UFormField>
    <UFormField
      :label="t('core.video.field.kind')"
      name="videoKind"
      required
    >
      <URadioGroup
        v-model="chosen"
        :items="kinds"
        orientation="horizontal"
      />
    </UFormField>
  </template>
</template>
