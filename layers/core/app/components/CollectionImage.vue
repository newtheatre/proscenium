<!-- A collection's image (C-60): the one in use, and a new one chosen, described, checked and put to
     use. A public image is never used without a description. -->
<script setup lang="ts">
const props = defineProps<{ collection: { id: string, image: { url: string, alt: string } | null } | null }>()
const emit = defineEmits<{ changed: [] }>()

const IMAGE_TYPES = 'image/png,image/jpeg,image/webp'
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { upload } = useDescribedUpload()
const toast = useToast()
const chosen = ref<File | null>(null)
const description = ref('')
const busy = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const path = computed(() => `/api/core/collections/${props.collection?.id}/image`)
const image = computed(() => props.collection?.image ?? null)

async function step(work: () => Promise<unknown>, done: string) {
  refusal.value = null
  busy.value = true
  try {
    await work()
    toast.add({ title: t(done), color: 'success' })
    chosen.value = null
    description.value = ''
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    busy.value = false
  }
}

function pick(file: unknown) {
  chosen.value = file instanceof File ? file : null
}
const use = () => step(async () => {
  const fileId = await upload('core.collection-image', props.collection!.id, chosen.value!, description.value.trim())
  await $api(path.value, { method: 'POST', body: { fileId } })
}, 'core.collections.image-used')
const remove = () => step(() => $api(path.value, { method: 'DELETE', body: {} }), 'core.collections.image-removed')
</script>

<template>
  <PageSection
    v-if="collection"
    :title="t('core.collections.image')"
    :description="t('core.collections.image-help')"
  >
    <div class="space-y-4">
      <RefusalNotice :refusal="refusal" />
      <img
        v-if="image"
        :src="image.url"
        :alt="image.alt"
        class="max-h-48 rounded-md border border-default object-contain"
      >
      <p
        v-else
        class="text-sm text-muted"
      >
        {{ t('core.collections.image-none') }}
      </p>
      <div
        v-if="chosen"
        class="space-y-3"
      >
        <UFormField
          name="description"
          :label="t('core.collections.image-description')"
          :help="t('core.collections.image-description-help')"
          :error="description.trim() ? undefined : t('core.collections.image-description-needed')"
          required
        >
          <UInput
            v-model="description"
            maxlength="300"
          />
        </UFormField>
        <p class="text-sm text-muted">
          {{ chosen.name }}
        </p>
        <div class="flex gap-2">
          <UButton
            :label="t('core.collections.image-use')"
            :loading="busy"
            :disabled="!description.trim()"
            @click="use"
          />
          <UButton
            :label="t('core.form.cancel')"
            color="neutral"
            variant="ghost"
            @click="chosen = null"
          />
        </div>
      </div>
      <div
        v-else
        class="flex flex-wrap gap-2"
      >
        <UFileUpload
          v-slot="{ open }"
          :accept="IMAGE_TYPES"
          :model-value="chosen"
          :dropzone="false"
          :interactive="false"
          :preview="false"
          @update:model-value="pick"
        >
          <UButton
            :label="t(image ? 'core.collections.image-replace' : 'core.collections.image-choose')"
            icon="i-lucide-upload"
            color="neutral"
            variant="outline"
            @click="open()"
          />
        </UFileUpload>
        <UButton
          v-if="image"
          :label="t('core.collections.image-remove')"
          icon="i-lucide-trash-2"
          color="error"
          variant="ghost"
          :loading="busy"
          @click="remove"
        />
      </div>
    </div>
  </PageSection>
</template>
