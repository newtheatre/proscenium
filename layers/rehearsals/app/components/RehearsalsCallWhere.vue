<!-- Where a call is (rule C3): a room the call books for itself, or a place in words, never both. -->
<script setup lang="ts">
import type { CallForm } from '../utils/callForm'

const form = defineModel<CallForm>({ required: true })
const { t } = useT()
const rooms = await useAPI<{ bookables: { id: string, name: string, venueName: string | null }[] }>('/api/spaces/bookings/options', { key: 'spaces:book-options' })
const roomItems = computed(() => (rooms.data.value?.bookables ?? []).map(b => ({ value: b.id, label: b.venueName ? `${b.name}, ${b.venueName}` : b.name })))
const whereItems = computed(() => [{ value: 'room', label: t('rehearsals.planner.in-a-room') }, { value: 'place', label: t('rehearsals.planner.elsewhere') }])
</script>

<template>
  <UFormField
    name="where"
    :label="t('rehearsals.planner.where')"
  >
    <URadioGroup
      v-model="form.where"
      :items="whereItems"
      orientation="horizontal"
    />
  </UFormField>
  <UFormField
    v-if="form.where === 'room'"
    name="bookableId"
    :label="t('rehearsals.planner.room-label')"
    :help="t('rehearsals.planner.room-help')"
    required
  >
    <USelectMenu
      v-model="form.bookableId"
      :items="roomItems"
      value-key="value"
    />
  </UFormField>
  <UFormField
    v-else
    name="place"
    :label="t('rehearsals.planner.place')"
    required
  >
    <UInput
      v-model="form.place"
      maxlength="200"
    />
  </UFormField>
</template>
