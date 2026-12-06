<!-- The bar till's age question, asked once for the sale by the first line that needs it, or from the
     receipt to change the answer: over the challenge age, the ID seen, or refuse. -->
<script setup lang="ts">
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ challengeAge: number, minimumAge?: number, idTypes: string[], forName: string | null }>()
const emit = defineEmits<{
  answer: [outcome: 'not_needed' | 'id_checked', idType: string | null]
  refuse: []
}>()

const { t } = useT()
const description = computed(() => [props.forName ? t('bar.desk.prompt.for', { name: props.forName }) : t('bar.desk.prompt.once'), props.minimumAge ? t('bar.desk.prompt.minimum', { age: props.minimumAge }) : ''].filter(Boolean).join(' '))
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('bar.desk.prompt.title', { age: challengeAge })"
    :description="description"
  >
    <template #body>
      <div class="grid gap-3">
        <!-- Neither answer is the default: the seller looks, then presses one. -->
        <UButton
          size="xl"
          block
          color="neutral"
          variant="outline"
          icon="i-lucide-user-round-check"
          class="min-h-14"
          :label="t('bar.desk.prompt.over')"
          @click="emit('answer', 'not_needed', null)"
        />
        <template v-if="idTypes.length">
          <p class="text-sm font-medium">
            {{ t('bar.desk.prompt.which-id') }}
          </p>
          <div class="grid grid-cols-2 gap-2">
            <UButton
              v-for="id in idTypes"
              :key="id"
              size="xl"
              block
              color="neutral"
              variant="outline"
              :label="t(`bar.desk.id-types.${id}`)"
              @click="emit('answer', 'id_checked', id)"
            />
          </div>
        </template>
        <UButton
          v-else
          size="xl"
          block
          color="neutral"
          variant="outline"
          icon="i-lucide-id-card"
          class="min-h-14"
          :label="t('bar.desk.prompt.checked')"
          @click="emit('answer', 'id_checked', null)"
        />
        <UButton
          size="xl"
          block
          color="error"
          variant="soft"
          icon="i-lucide-ban"
          :label="t('bar.desk.refuse-sale')"
          @click="emit('refuse')"
        />
      </div>
    </template>
  </UModal>
</template>
