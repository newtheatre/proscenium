<!-- S14 Confirm (COM-04): the link in the confirmation email. Opening it changes nothing, because mail
     scanners open links too; the button confirms. A link that no longer works offers a new one. -->
<script setup lang="ts">
definePageMeta({ key: 'communications-confirm' })
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const route = useRoute()
const token = computed(() => String(route.params.token))
useHead({ meta: [{ name: 'referrer', content: 'no-referrer' }] })
useSeoMeta({ title: () => t('communications.confirm.title'), robots: 'noindex' })

const done = ref<{ list: string } | null>(null)
const resent = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const stale = computed(() => refusal.value?.code === 'communications.link.invalid')
function post<T>(path: string) {
  return $api<T>(path, { method: 'POST', body: { token: token.value } })
}

async function confirm() {
  refusal.value = null
  try {
    done.value = await post<{ list: string }>('/api/communications/confirm')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
async function again() {
  try {
    await post('/api/communications/confirm/again')
  }
  catch {
    // One answer whether or not a new link could be sent, as the sign-up box gives.
  }
  resent.value = true
}
</script>

<template>
  <PageFrame
    :title="done ? t('communications.confirm.done-title') : t('communications.confirm.title')"
    width="reading"
  >
    <div class="space-y-6">
      <p v-if="done">
        {{ t('communications.confirm.done-body', { list: done.list }) }}
      </p>
      <p v-else-if="resent">
        {{ t('communications.confirm.resent') }}
      </p>
      <template v-else-if="stale">
        <p>{{ t('communications.confirm.stale') }}</p>
        <UButton
          size="xl"
          class="justify-center max-sm:w-full"
          loading-auto
          :label="t('communications.confirm.again')"
          @click="again"
        />
      </template>
      <template v-else>
        <p>{{ t('communications.confirm.body') }}</p>
        <RefusalNotice :refusal="refusal" />
        <UButton
          size="xl"
          class="justify-center max-sm:w-full"
          loading-auto
          :label="t('communications.confirm.button')"
          @click="confirm"
        />
      </template>
    </div>
  </PageFrame>
</template>
