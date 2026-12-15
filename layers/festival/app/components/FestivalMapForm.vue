<!-- The festival map (part 3) on the festival page: the map in use, a new image described before it
     is used, and taking the map down. -->
<script setup lang="ts">
import { LIMITS } from '../../shared/festival'
import type { FestivalView } from '../../shared/festival'

const props = defineProps<{ festival: FestivalView, disabled: boolean }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const toast = useToast()
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const { upload } = useDescribedUpload()
const form = reactive<{ file: File | null, altText: string }>({ file: null, altText: '' })
const busy = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const base = computed(() => `/api/festival/festivals/${props.festival.id}/map`)

async function run(fn: () => Promise<unknown>, done: string) {
  busy.value = true
  refusal.value = null
  try {
    await fn()
    toast.add({ title: done, color: 'success' })
    Object.assign(form, { file: null, altText: '' })
    emit('saved')
  }
  catch (e) {
    // An upload that fails before reaching the server throws a plain Error whose message says why.
    refusal.value = e instanceof Error && !('data' in e) ? { ...toRefusal(e), reason: e.message } : toRefusal(e)
  }
  finally {
    busy.value = false
  }
}
const use = () => run(async () => {
  const id = await upload('festival.map', props.festival.id, form.file!, form.altText.trim())
  await $api(base.value, { method: 'PUT', body: { fileId: id } })
}, t('festival.map.used'))
async function remove() {
  if (!await confirm({ verb: t('festival.map.remove-verb'), thing: t('festival.map.the-map', { name: props.festival.season.name }), consequence: t('festival.map.remove-consequence'), button: t('festival.map.remove') })) return
  await run(() => $api(base.value, { method: 'DELETE' }), t('festival.map.removed'))
}
</script>

<template>
  <div class="space-y-4">
    <RefusalNotice :refusal="refusal" />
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
          color="neutral"
          variant="outline"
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
