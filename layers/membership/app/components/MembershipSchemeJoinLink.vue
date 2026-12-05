<!-- A scheme's join page (MEM-10) as its page in Admin shows it: the address to copy, and a poster
     with a QR code of it to print. -->
<script setup lang="ts">
import type { MembershipScheme } from '../utils/membership-scheme'

const props = defineProps<{ scheme: MembershipScheme }>()
const { t } = useT()
const toast = useToast()
const { data: brand } = await useBrand()
const origin = useRequestURL().origin
const joinLink = computed(() => `${origin}/join/${props.scheme.key}`)
const copied = ref(false)
async function copy() {
  await navigator.clipboard.writeText(joinLink.value)
  copied.value = true
  setTimeout(() => { copied.value = false }, 2000) // not-policy: how long the button says it copied
}
async function downloadPoster() {
  const s = props.scheme
  try {
    const logo = await posterLogo(brand.value?.logo?.url)
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--brand-ink').trim() || null
    await downloadMembershipPoster(membershipPosterSvg({ theatre: brand.value?.name ?? t('core.public.default-name'), title: t('membership.join.title', { scheme: s.name }), summary: s.summary, url: joinLink.value, scan: t('membership.join.poster-scan'), logo, ink }), `${s.key}-join-poster.png`)
  }
  catch (e) {
    toast.add({ title: t('membership.join.poster-failed'), description: (e as Error).message, color: 'error' })
  }
}
</script>

<template>
  <PageSection
    :title="t('membership.join.admin-title')"
    :description="t(scheme.state === 'open' ? 'membership.join.admin-help' : 'membership.join.admin-help-not-open')"
  >
    <UFormField :label="t('membership.join.admin-link')">
      <UFieldGroup class="flex">
        <UInput
          :model-value="joinLink"
          readonly
          class="min-w-0 flex-1 font-mono"
        />
        <UButton
          color="neutral"
          variant="outline"
          :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
          :label="copied ? t('membership.join.copied') : t('membership.join.copy')"
          @click="copy"
        />
      </UFieldGroup>
    </UFormField>
    <template #actions>
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-qr-code"
        :label="t('membership.join.poster')"
        loading-auto
        @click="downloadPoster"
      />
    </template>
  </PageSection>
</template>
