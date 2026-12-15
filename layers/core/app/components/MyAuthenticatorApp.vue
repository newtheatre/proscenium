<!-- The authenticator app (ID-14) on My account's Signing in: whether one is on, and adding one by its
     secret and first code. Adding and removing need a fresh re-assertion, which `$api` asks for in place. -->
<script setup lang="ts">
import { z } from 'zod'
import type { RefusalView } from '../utils/refusal'

defineProps<{ authenticator: { addedAt: number } | null }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { confirm } = useConfirm()
const toast = useToast()
const { dayLong: day } = useDates()
const refusal = ref<RefusalView | null>(null)

const setup = ref<{ secret: string, uri: string } | null>(null)
const appDigits = ref<number[]>([])
const APP_CODE_LENGTH = 6 // not-policy: an authenticator app shows six digits
const appCode = computed(() => appDigits.value.join(''))
const appSchema = z.object({ code: z.string().regex(/^\d{6}$/, t('core.form.invalid.code', { count: APP_CODE_LENGTH })) }) // not-policy: six digits
const appForm = useFormRef('appForm')
// The secret in groups of four, easier to type by hand.
const groupedSecret = computed(() => setup.value?.secret.match(/.{1,4}/g)?.join(' ') ?? '')

async function startApp() {
  refusal.value = null
  try {
    setup.value = await $api<{ secret: string, uri: string }>('/api/core/me/authenticator/start', { method: 'POST', body: {} })
    appDigits.value = []
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}

async function confirmApp() {
  refusal.value = null
  try {
    await $api('/api/core/me/authenticator/confirm', { method: 'POST', body: { code: appCode.value } })
    setup.value = null
    toast.add({ title: t('core.me.sign-in.app-added'), color: 'success' })
    emit('changed')
  }
  catch (e) {
    appDigits.value = []
    refusal.value = toRefusal(e)
    appForm.value?.setErrors(fieldErrors(refusal.value))
  }
}

async function removeApp() {
  if (!await confirm({ verb: t('core.me.sign-in.remove-verb'), thing: t('core.me.sign-in.app-thing'), consequence: t('core.me.sign-in.app-remove-consequence') })) return
  refusal.value = null
  try {
    await $api('/api/core/me/authenticator', { method: 'DELETE', body: {} })
    toast.add({ title: t('core.me.sign-in.app-removed'), color: 'success' })
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <PageSection
    :title="t('core.me.sign-in.app')"
    :description="t('core.me.sign-in.app-help')"
  >
    <RefusalNotice :refusal="refusal" />
    <p
      v-if="authenticator"
      class="text-sm"
    >
      {{ t('core.me.sign-in.app-on', { date: day(authenticator.addedAt) }) }}
    </p>
    <div
      v-else-if="setup"
      class="flex flex-wrap items-start gap-6"
    >
      <div class="w-44 shrink-0">
        <QrCode
          :value="setup.uri"
          :label="t('core.me.sign-in.app-qr')"
        />
      </div>
      <UForm
        ref="appForm"
        :schema="appSchema"
        :state="{ code: appCode }"
        class="flex flex-col gap-4"
        novalidate
        @submit="confirmApp"
      >
        <p class="text-sm text-muted">
          {{ t('core.me.sign-in.app-cant-scan') }} <code class="font-mono text-default">{{ groupedSecret }}</code>
        </p>
        <UFormField
          :label="t('core.me.sign-in.app-code')"
          name="code"
        >
          <UPinInput
            v-model="appDigits"
            otp
            type="number"
            :length="APP_CODE_LENGTH"
          />
        </UFormField>
        <div class="flex gap-2">
          <UButton
            type="submit"
            loading-auto
            :label="t('core.me.sign-in.app-turn-on')"
          />
          <UButton
            color="neutral"
            variant="ghost"
            :label="t('core.me.sign-in.app-cancel')"
            @click="setup = null"
          />
        </div>
      </UForm>
    </div>
    <template
      v-if="!setup"
      #footer
    >
      <UButton
        v-if="authenticator"
        color="error"
        variant="ghost"
        loading-auto
        :label="t('core.me.sign-in.remove')"
        @click="removeApp()"
      />
      <UButton
        v-else
        icon="i-lucide-smartphone"
        color="neutral"
        variant="outline"
        loading-auto
        :label="t('core.me.sign-in.app-add')"
        @click="startApp()"
      />
    </template>
  </PageSection>
</template>
