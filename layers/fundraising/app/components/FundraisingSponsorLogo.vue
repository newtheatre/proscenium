<!-- A sponsor's logo (S4, FR-33): the one in use, and a new one uploaded, described and put to use.
     Core checks the upload first, so putting it to use waits a moment while it is checked. -->
<script setup lang="ts">
const props = defineProps<{ sponsorshipId: string, sponsorName: string, logo: { url: string, alt: string | null } | null, canManage: boolean }>()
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
const base = computed(() => `/api/fundraising/sponsorships/${props.sponsorshipId}/logo`)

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
    const made = await $api<{ id: string }>('/api/core/files', { method: 'POST', query: { slot: 'fundraising.sponsor-logo', owner: props.sponsorshipId, name: file.name }, body: file, headers: { 'content-type': file.type || 'application/octet-stream' } })
    upload.value = { id: made.id, name: file.name }
    description.value = t('fundraising.sponsor-logo.default-alt', { sponsor: props.sponsorName })
  }
  catch (e) { refusal.value = toRefusal(e) }
}

async function attach(fileId: string) {
  for (let tries = 0; ; tries++) {
    try {
      return await $api(base.value, { method: 'POST', body: { fileId } })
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
  }, 'fundraising.sponsor-logo.used')
  if (done) upload.value = null
}

const remove = () => run(() => $api(base.value, { method: 'DELETE', body: {} }), 'fundraising.sponsor-logo.removed')
</script>

<template>
  <PageSection
    :title="t('fundraising.sponsor-logo.title')"
    :description="t('fundraising.sponsor-logo.help')"
  >
    <div class="space-y-4">
      <RefusalNotice :refusal="refusal" />
      <div
        v-if="logo"
        class="flex h-24 w-48 items-center justify-center rounded-lg border border-default bg-white p-3"
      >
        <img
          :src="logo.url"
          :alt="logo.alt ?? sponsorName"
          class="max-h-full max-w-full object-contain"
        >
      </div>
      <p
        v-else
        class="text-sm text-muted"
      >
        {{ t('fundraising.sponsor-logo.none') }}
      </p>
      <div
        v-if="upload"
        class="space-y-3"
      >
        <UFormField
          name="logoAlt"
          :label="t('fundraising.sponsor-logo.description')"
          :help="t('fundraising.sponsor-logo.description-help', { file: upload.name })"
          :error="description.trim() ? undefined : t('fundraising.sponsor-logo.description-needed')"
          required
        >
          <UInput
            v-model="description"
            maxlength="300"
          />
        </UFormField>
        <div class="flex gap-2">
          <UButton
            :label="t('fundraising.sponsor-logo.use')"
            :loading="busy"
            @click="use"
          />
          <UButton
            :label="t('fundraising.sponsor-logo.discard')"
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
            :label="t(logo ? 'fundraising.sponsor-logo.replace' : 'fundraising.sponsor-logo.upload')"
            icon="i-lucide-upload"
            color="neutral"
            variant="outline"
            @click="open()"
          />
        </UFileUpload>
        <UButton
          v-if="logo"
          :label="t('fundraising.sponsor-logo.remove')"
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
