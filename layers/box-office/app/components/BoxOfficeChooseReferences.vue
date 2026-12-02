<!-- The references one ticket type takes on Choose tickets: one box a ticket, such as a student ID, or
     a friend's member number past a member's own tickets (V14); and asking staff to check one by hand. -->
<script setup lang="ts">
import { chooseKey, injectChooseTickets, type ChooseType } from '../composables/useChooseTickets'

defineProps<{ bandId: string, type: ChooseType }>()

const { t } = useT()
const { references, typedNumbers, forFriends, whose, setReference, referenceRefusal, mayAsk, typing, asking, askCheck } = injectChooseTickets()
// Each reference box has an id of its own, so its label never points at the stepper (UFormField's id).
const referenceId = useId()
</script>

<template>
  <div class="space-y-2">
    <UFormField :error="referenceRefusal?.reason">
      <div class="space-y-2">
        <UInput
          v-for="n in typedNumbers(bandId, type)"
          :id="`${referenceId}-${bandId}-${type.ticketTypeId}-${n}`"
          :key="n"
          :model-value="references[chooseKey(bandId, type.ticketTypeId)]?.[n - 1] ?? ''"
          :aria-label="forFriends(type) ? t('box-office.book.friends.reference', { whose: whose(type), n }) : t('box-office.book.reference', { label: type.reference!.field ?? type.reference!.label, n })"
          :placeholder="t('box-office.book.reference-placeholder', { n })"
          autocomplete="off"
          maxlength="64"
          size="lg"
          class="block max-w-xs"
          @update:model-value="setReference(bandId, type.ticketTypeId, n - 1, String($event))"
        />
      </div>
    </UFormField>
    <UButton
      v-if="mayAsk && typing(type)"
      size="xs"
      color="neutral"
      variant="link"
      class="px-0"
      :loading="asking"
      :label="t('box-office.book.ask.button')"
      @click="askCheck(type.ticketTypeId)"
    />
  </div>
</template>
