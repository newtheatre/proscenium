<!-- The festival map (part 3) on the festival page: the map in use, a new image described before it
     is used, and taking the map down. -->
<script setup lang="ts">
import { FESTIVAL_IMAGE_WORDS, LIMITS } from '../../shared/festival'
import type { FestivalView } from '../../shared/festival'

const props = defineProps<{ festival: FestivalView, disabled: boolean }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const toast = useToast()
const { toRefusal } = useRefusal()
const { upload } = useImageUpload(FESTIVAL_IMAGE_WORDS)
const form = reactive<{ file: File | null, altText: string }>({ file: null, altText: '' })
const busy = ref(false)
const base = computed(() => `/api/festival/festivals/${props.festival.id}/map`)

async function run(fn: () => Promise<unknown>, done: string) {
  busy.value = true
  try {
    await fn()
    toast.add({ title: done })
    Object.assign(form, { file: null, altText: '' })
    emit('saved')
  }
  catch (e) {
    toast.add({ title: e instanceof Error && !('data' in e) ? e.message : toRefusal(e).reason, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
const use = () => run(async () => {
  const id = await upload('festival.map', props.festival.id, form.file!, form.altText.trim())
  await $api(base.value, { method: 'PUT', body: { fileId: id } })
}, t('festival.map.used'))
const remove = () => run(() => $api(base.value, { method: 'DELETE' }), t('festival.map.removed'))
</script>

<template>
  <div class="space-y-4">
    <FestivalMapImage
      v-if="festival.map"
      :map="festival.map"
    />
    <p
      v-else
      class="text-sm text-muted"
    >
      {{ t('festival.map.none') }}
    </p>
    <UForm
      v-if="!disabled"
      :state="form"
      :validate="() => form.file && !form.altText.trim() ? [{ name: 'altText', message: t('festival.map.describe') }] : needs({ file: form.file })"
      class="space-y-4"
      novalidate
      @submit="use"
    >
      <UFormField
        name="file"
        :label="festival.map ? t('festival.map.replace') : t('festival.map.choose')"
      >
        <UFileUpload
          v-model="form.file"
          accept="image/png,image/jpeg,image/webp"
          :label="t('festival.works.form.choose-image')"
        />
      </UFormField>
      <UFormField
        v-if="form.file"
        name="altText"
        :label="t('festival.map.alt')"
        :help="t('festival.map.alt-help')"
        required
      >
        <UTextarea
          v-model="form.altText"
          :maxlength="LIMITS.altText"
          autoresize
        />
      </UFormField>
      <div class="flex flex-wrap gap-2">
        <UButton
          type="submit"
          :label="t('festival.map.use')"
          :loading="busy"
        />
        <UButton
          v-if="festival.map"
          :label="t('festival.map.remove')"
          color="error"
          variant="outline"
          :disabled="busy"
          @click="remove"
        />
      </div>
    </UForm>
  </div>
</template>
