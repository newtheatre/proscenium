<!-- Errors: a page that does not exist (which is also how a shell the viewer has no business in
     answers), a refusal that says why and what would let the person through, and a failure. A screen
     refused to someone in its shell is drawn inside that shell, with its menu (interface part 3). -->
<script setup lang="ts">
import type { NuxtError } from '#app'
import type { RefusalView } from './utils/refusal'

import { shellOf } from '../shared/navigation'

const props = defineProps<{ error: NuxtError<Partial<RefusalView> | undefined> }>()
const { t } = useT()
const route = useRoute()
const locale = await useUiLocale()

const refused = computed(() => props.error.statusCode === 403 && props.error.data?.reason)
// Only a refusal naming the screen's permission comes from someone the shell admits; staff outside Admin get the plain page.
const SHELL_LAYOUTS = { admin: 'admin', console: 'console', members: 'members' } as const
const shell = computed(() => {
  const name = shellOf(route.path)
  return refused.value && props.error.data?.detail?.ability && name && name in SHELL_LAYOUTS ? SHELL_LAYOUTS[name as keyof typeof SHELL_LAYOUTS] : null
})
const refusal = computed(() => {
  const ability = props.error.data?.detail?.ability
  return {
    reason: phrase(props.error.data?.reason) ?? '',
    remedy: ability ? t('core.refused.ask-for', { ability: t(ability) }) : phrase(props.error.data?.remedy),
    code: props.error.data?.code,
  }
})
const missing = computed(() => props.error.statusCode === 404)
const limited = computed(() => props.error.statusCode === 429)
const title = computed(() => refused.value ? t('core.refused.title') : missing.value ? t('core.not-found.title') : limited.value ? t('core.rate-limited.title') : t('core.failed.title'))
useHead({ title })
const home = () => clearError({ redirect: '/' })
const description = computed(() => refused.value ? undefined : missing.value ? t('core.not-found.description') : limited.value ? t('core.rate-limited.description') : t('core.failed.reason'))
// After a pause the same address usually opens, so a rate limit offers to try it again.
const retry = () => clearError({ redirect: route.fullPath })
</script>

<template>
  <UApp :locale="locale">
    <NuxtLayout
      v-if="shell"
      :name="shell"
    >
      <PageFrame
        :title="title"
        width="reading"
      >
        <RefusalPanel :refusal="refusal" />
      </PageFrame>
    </NuxtLayout>
    <NuxtLayout
      v-else
      name="default"
    >
      <UError
        as="div"
        :error="{ statusCode: error.statusCode, statusMessage: title, message: description }"
        :ui="{ links: 'flex-col items-center' }"
      >
        <!-- The refusal is an alert, which cannot sit in the message's paragraph, so it leads the links. -->
        <template #links>
          <RefusalPanel
            v-if="refused"
            :refusal="refusal"
            :sign-in-to="`/sign-in?next=${encodeURIComponent(route.fullPath)}`"
          />
          <UButton
            v-if="limited"
            :label="t('core.failed.retry')"
            @click="retry"
          />
          <UButton
            :label="t('core.error.home')"
            color="neutral"
            variant="outline"
            @click="home"
          />
        </template>
      </UError>
    </NuxtLayout>
  </UApp>
</template>
