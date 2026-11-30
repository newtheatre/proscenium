<!-- Find a time's named people (F1): a person picker kept to people the organiser plans for, then the
     people chosen so far, each with a way to take them off again. -->
<script setup lang="ts">
const ids = defineModel<string[]>({ required: true })
const { t } = useT()
const names = ref<Record<string, string>>({})
const picking = ref<string | undefined>()

function add(person: { id: string, label: string } | undefined) {
  if (!person) return
  names.value = { ...names.value, [person.id]: person.label }
  if (!ids.value.includes(person.id)) ids.value = [...ids.value, person.id]
  void nextTick(() => { picking.value = undefined })
}
const remove = (id: string) => { ids.value = ids.value.filter(i => i !== id) }
</script>

<template>
  <div class="space-y-2">
    <PersonPicker
      v-model="picking"
      endpoint="/api/availability/find/people"
      :exclude="ids"
      :placeholder="t('availability.find.named-choose')"
      @picked="add"
    />
    <ul
      v-if="ids.length"
      class="flex flex-wrap gap-2"
      :aria-label="t('availability.find.named')"
    >
      <li
        v-for="id in ids"
        :key="id"
      >
        <UBadge
          color="neutral"
          variant="subtle"
          size="lg"
          class="gap-1 pe-0.5"
        >
          {{ names[id] ?? t('availability.find.named-someone') }}
          <IconButton
            icon="i-lucide-x"
            size="xs"
            :label="t('availability.find.named-remove', { name: names[id] ?? '' })"
            @click="remove(id)"
          />
        </UBadge>
      </li>
    </ul>
  </div>
</template>
