<!-- The bar till's refusal window: what is refused (when the sale holds something that carries on),
     an optional description, and the theatre's reasons as buttons; pressing one records the refusal. -->
<script setup lang="ts">
import type { Refusing } from '../composables/useBarTillRefusal'

const refusing = defineModel<Refusing | null>('refusing', { required: true })
defineProps<{
  hasLines: boolean
  /** Whether the seller says what is refused: only the age-restricted lines, or the whole sale. */
  scoped: boolean
  restrictedNames: string
  describes: boolean
  reasons: { value: string, label: string }[]
  saving: boolean
  problem: Refusal | null
}>()
const emit = defineEmits<{ refuse: [reasonTermId: string], back: [] }>()

const { t } = useT()
</script>

<template>
  <UModal
    :open="!!refusing"
    :title="hasLines || refusing?.entry ? t('bar.desk.refuse-sale') : t('bar.desk.record-refusal')"
    :description="t('bar.desk.refusal.why')"
    @update:open="v => { if (!v) refusing = null }"
  >
    <template #body>
      <div
        v-if="refusing"
        class="grid gap-4"
      >
        <RefusalNotice :refusal="problem" />
        <URadioGroup
          v-if="scoped"
          v-model="refusing.scope"
          variant="card"
          size="md"
          :ui="{ base: 'size-4', indicator: 'after:size-1.5' }"
          :legend="t('bar.desk.refusal.what')"
          :items="[
            { value: 'restricted', label: t('bar.desk.refusal.restricted'), description: t('bar.desk.refusal.restricted-help', { names: restrictedNames }) },
            { value: 'all', label: t('bar.desk.refusal.all'), description: t('bar.desk.refusal.all-help') },
          ]"
        />
        <p
          v-else-if="hasLines"
          class="text-sm"
        >
          <span class="font-medium">{{ t('bar.desk.refusal.all') }}.</span> {{ t('bar.desk.refusal.all-only') }}
        </p>
        <UFormField
          v-if="describes"
          :label="t('bar.desk.refusal.description')"
          :hint="`${refusing.description.length}/120`"
          :help="t('bar.desk.refusal.description-help')"
          name="description"
        >
          <UTextarea
            v-model="refusing.description"
            :maxlength="120"
            :rows="2"
          />
        </UFormField>
        <div
          role="group"
          :aria-label="t('bar.desk.refusal.reason')"
          class="grid gap-2 sm:grid-cols-2"
        >
          <UButton
            v-for="r in reasons"
            :key="r.value"
            size="xl"
            block
            color="error"
            variant="soft"
            :loading="saving"
            class="h-auto min-h-12"
            @click="emit('refuse', r.value)"
          >
            <span class="whitespace-normal break-words text-start">{{ r.label }}</span>
          </UButton>
        </div>
        <UButton
          v-if="refusing.from === 'prompt'"
          block
          color="neutral"
          variant="ghost"
          icon="i-lucide-arrow-left"
          :disabled="saving"
          :label="t('bar.desk.prompt.back')"
          @click="emit('back')"
        />
      </div>
    </template>
  </UModal>
</template>
