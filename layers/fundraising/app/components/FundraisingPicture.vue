<!-- A picture on a record, a sponsor's logo (S4) or a campaign's image (P2): the one in use, and a new
     one uploaded, described and put to use. Core checks the upload first, so using it waits a moment. -->
<script setup lang="ts">
const props = defineProps<{ kind: 'sponsor-logo' | 'campaign-image', endpoint: string, ownerId: string, defaultAlt: string, picture: { url: string, alt: string | null } | null, canManage: boolean }>()
const emit = defineEmits<{ changed: [] }>()

const TYPES = 'image/png,image/jpeg,image/webp'
const TRIES = 10 // not-policy: how long to wait for the check, with WAIT_MS
const WAIT_MS = 1500 // not-policy: how soon to look again
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const busy = ref(false)
const picked = ref<File | null>(null)
const upload = ref<{ id: string, name: string } | null>(null)
const description = ref('')
const words = (key: string) => `fundraising.${props.kind}.${key}`
// A logo sits whole on white; a campaign's image fills a wide frame, as on its card.
const frame = computed(() => props.kind === 'sponsor-logo'
  ? { box: 'flex h-24 w-48 items-center justify-center rounded-lg border border-default bg-white p-3', img: 'max-h-full max-w-full object-contain' }
  : { box: 'aspect-video w-full max-w-md overflow-hidden rounded-lg border border-default', img: 'size-full object-cover' })

async function run(fn: () => Promise<unknown>, done: string) {
  refusal.value = null
  busy.value = true
  try {
    await fn()
    toast.add({ title: t(done), color: 'success' })
    emit('changed')
    return true
  }
  catch (e) {
    refusal.value = toRefusal(e)
    return false
  }
  finally {
    busy.value = false
  }
}

async function send(chosen: File | File[] | null | undefined) {
  picked.value = null
  const file = [chosen ?? []].flat()[0]
  if (!file) return
  refusal.value = null
  try {
    const made = await $api<{ id: string }>('/api/core/files', { method: 'POST', query: { slot: `fundraising.${props.kind}`, owner: props.ownerId, name: file.name }, body: file, headers: { 'content-type': file.type || 'application/octet-stream' } })
    upload.value = { id: made.id, name: file.name }
    description.value = props.defaultAlt
  }
  catch (e) { refusal.value = toRefusal(e) }
}

async function attach(fileId: string) {
  for (let tries = 0; ; tries++) {
    try {
      return await $api(props.endpoint, { method: 'POST', body: { fileId } })
    }
    catch (e) {
      if (toRefusal(e).code !== 'core.files.not-ready' || tries >= TRIES) throw e
      await new Promise(resolve => setTimeout(resolve, WAIT_MS))
    }
  }
}

async function use() {
  const file = upload.value
  if (!file || !description.value.trim()) return
  const done = await run(async () => {
    await $api(`/api/core/files/${file.id}`, { method: 'PATCH', body: { altText: description.value.trim() } })
    await attach(file.id)
  }, words('used'))
  if (done) upload.value = null
}

const remove = () => run(() => $api(props.endpoint, { method: 'DELETE', body: {} }), words('removed'))
</script>

<template>
  <PageSection
    :title="t(words('title'))"
    :description="t(words('help'))"
  >
    <div class="space-y-4">
      <RefusalNotice :refusal="refusal" />
      <div
        v-if="picture"
        :class="frame.box"
      >
        <img
          :src="picture.url"
          :alt="picture.alt ?? defaultAlt"
          :class="frame.img"
        >
      </div>
      <p
        v-else
        class="text-sm text-muted"
      >
        {{ t(words('none')) }}
      </p>
      <div
        v-if="upload"
        class="space-y-3"
      >
        <UFormField
          name="pictureAlt"
          :label="t(words('description'))"
          :help="t(words('description-help'), { file: upload.name })"
          :error="description.trim() ? undefined : t(words('description-needed'))"
          required
        >
          <UInput
            v-model="description"
            maxlength="300"
          />
        </UFormField>
        <div class="flex gap-2">
          <UButton
            :label="t(words('use'))"
            :loading="busy"
            @click="use"
          />
          <UButton
            :label="t(words('discard'))"
            color="neutral"
            variant="ghost"
            @click="upload = null"
          />
        </div>
      </div>
      <div
        v-else-if="canManage"
        class="flex flex-wrap gap-2"
      >
        <UFileUpload
          v-slot="{ open }"
          :accept="TYPES"
          :model-value="picked"
          :dropzone="false"
          :interactive="false"
          :preview="false"
          @update:model-value="send"
        >
          <UButton
            :label="t(words(picture ? 'replace' : 'upload'))"
            icon="i-lucide-upload"
            color="neutral"
            variant="outline"
            @click="open()"
          />
        </UFileUpload>
        <UButton
          v-if="picture"
          :label="t(words('remove'))"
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
