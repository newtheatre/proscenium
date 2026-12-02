<!-- The buyer's details on Check and pay, inside its form: a name and email for someone not signed in, or
     who is signed in and where their tickets go; and, for an age-restricted show, the buyer's word on age. -->
<script setup lang="ts">
const props = defineProps<{ ageMin: number | null }>()
const form = defineModel<{ name: string, email: string, ageConfirmed: boolean }>({ required: true })

const { t } = useT()
const { $api } = useNuxtApp()
const { viewer } = useViewer()
const { signOut } = useSignOut()
const detailsNeeded = computed(() => !viewer.value.signedIn)
// Where a signed-in buyer's tickets go: their account's audience address.
const sendTo = ref<string | null>(null)
watch(() => viewer.value.signedIn, async (signedIn) => {
  if (!signedIn) return
  const found = await $api<{ addresses: { address: string, audience: boolean }[] }>('/api/core/me/addresses').catch(() => null)
  sendTo.value = found?.addresses.find(a => a.audience)?.address ?? null
}, { immediate: true })
</script>

<template>
  <template v-if="detailsNeeded">
    <UFormField
      name="name"
      :label="t('box-office.basket.name')"
    >
      <UInput
        v-model="form.name"
        autocomplete="name"
        maxlength="120"
      />
    </UFormField>
    <UFormField
      name="email"
      :label="t('box-office.basket.email')"
      :help="t('box-office.basket.email-help')"
      required
    >
      <UInput
        v-model="form.email"
        type="email"
        autocomplete="email"
        maxlength="254"
      />
    </UFormField>
  </template>
  <p
    v-else
    class="text-sm text-muted"
  >
    {{ sendTo ? t('box-office.basket.signed-in-to', { name: viewer.name ?? '', address: sendTo }) : t('box-office.basket.signed-in', { name: viewer.name ?? '' }) }}
    {{ t('box-office.basket.not-you') }}
    <UButton
      variant="link"
      class="p-0 align-baseline"
      :label="t('box-office.basket.sign-out')"
      @click="signOut()"
    />
  </p>
  <UFormField
    v-if="props.ageMin !== null"
    name="ageConfirmed"
  >
    <UCheckbox
      v-model="form.ageConfirmed"
      :label="t('box-office.basket.age.confirm', { age: props.ageMin })"
    />
  </UFormField>
</template>
