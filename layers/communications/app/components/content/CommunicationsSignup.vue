<!-- The sign-up component (COM-03), for a content page: ::communications-signup{lists="season-news"}.
     Each list has its own box beside its consent wording, never ticked to begin with. Signed out it
     asks for an address and always answers "check your email"; signed in it joins at once. -->
<script setup lang="ts">
import { z } from 'zod'

const props = defineProps<{ lists: string, title?: string }>()
const { t } = useT()
const keys = props.lists.split(',').map(k => k.trim()).filter(Boolean)
const { lists: offered, state, answer, refusal, signedIn, send } = useSignup(keys)
const turnstile = ref<{ waitForToken: () => Promise<string>, reset: () => void } | null>(null)

const schema = computed(() => z.object({
  email: signedIn.value ? z.string() : z.email(t('communications.signup.email-needed')),
  ticked: z.array(z.string()).min(1, t('communications.signup.tick-needed')),
}))
async function submit() {
  await send(() => turnstile.value?.waitForToken() ?? Promise.resolve(''))
  if (refusal.value) turnstile.value?.reset()
}
function tick(key: string, on: boolean | 'indeterminate') {
  state.ticked = on === true ? [...state.ticked, key] : state.ticked.filter(k => k !== key)
}
</script>

<template>
  <section
    v-if="offered.length"
    class="not-prose space-y-4 rounded-lg border border-default p-4 sm:p-6"
    :aria-label="props.title || t('communications.signup.title')"
  >
    <h2 class="text-lg font-semibold text-highlighted">
      {{ props.title || t('communications.signup.title') }}
    </h2>
    <p
      v-if="answer"
      role="status"
    >
      {{ t(`communications.signup.answer.${answer}`) }}
    </p>
    <UForm
      v-else
      :state="state"
      :schema="schema"
      novalidate
      class="space-y-4"
      @submit="submit"
    >
      <UFormField
        v-if="!signedIn"
        name="email"
        :label="t('communications.signup.email')"
      >
        <UInput
          v-model="state.email"
          type="email"
          autocomplete="email"
        />
      </UFormField>
      <UFormField name="ticked">
        <div class="space-y-3">
          <UCheckbox
            v-for="list in offered"
            :key="list.key"
            :model-value="state.ticked.includes(list.key)"
            :label="list.name"
            :description="list.wording ?? list.description ?? undefined"
            @update:model-value="tick(list.key, $event)"
          />
        </div>
      </UFormField>
      <RefusalNotice :refusal="refusal" />
      <TurnstileCheck
        v-if="!signedIn"
        ref="turnstile"
        quiet
      />
      <UButton
        type="submit"
        loading-auto
        class="justify-center max-sm:w-full"
        :label="t('communications.signup.button')"
      />
    </UForm>
  </section>
</template>
