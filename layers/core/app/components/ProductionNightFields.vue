<!-- The night's timings on a production's Details tab: running time, doors, intervals, capacity and
     latecomers, each falling back to the theatre's own. Fields of the form around it. -->
<script setup lang="ts">
defineProps<{
  theatre: { runningMinutes: number, doorsBeforeMinutes: number, intervalMinutes: number }
  latecomerItems: { value: string, label: string }[]
}>()
const runningMinutes = defineModel<number | null>('runningMinutes', { required: true })
const doorsBeforeMinutes = defineModel<number | null>('doorsBeforeMinutes', { required: true })
const intervalCount = defineModel<number>('intervalCount', { required: true })
const intervalMinutes = defineModel<number | null>('intervalMinutes', { required: true })
const capacity = defineModel<number | null>('capacity', { required: true })
const latecomers = defineModel<string>('latecomers', { required: true })
const { t } = useT()
</script>

<template>
  <FieldGroup :title="t('core.production.groups.night')">
    <div class="grid gap-4 sm:grid-cols-2">
      <UFormField
        :label="t('core.production.fields.running')"
        :hint="t('core.production.fields.running-hint')"
        name="runningMinutes"
      >
        <DefaultedMinutes
          v-model="runningMinutes"
          :fallback="theatre.runningMinutes"
          :min="1"
          :label="t('core.production.fields.running')"
        />
      </UFormField>
      <UFormField
        :label="t('core.production.fields.doors')"
        name="doorsBeforeMinutes"
      >
        <DefaultedMinutes
          v-model="doorsBeforeMinutes"
          :fallback="theatre.doorsBeforeMinutes"
          :max="180"
          :label="t('core.production.fields.doors')"
        />
      </UFormField>
      <UFormField
        :label="t('core.production.fields.intervals')"
        name="intervalCount"
      >
        <FieldNumber
          v-model="intervalCount"
          :min="0"
          :max="10"
        />
      </UFormField>
      <UFormField
        :label="t('core.production.fields.interval')"
        name="intervalMinutes"
      >
        <DefaultedMinutes
          v-model="intervalMinutes"
          :fallback="theatre.intervalMinutes"
          :max="120"
          :label="t('core.production.fields.interval')"
        />
      </UFormField>
      <UFormField
        :label="t('core.production.fields.capacity')"
        name="capacity"
      >
        <FieldNumber
          v-model="capacity"
          class="w-48"
          :placeholder="t('core.production.fields.capacity-placeholder')"
          :min="1"
        />
      </UFormField>
      <UFormField
        :label="t('core.production.fields.latecomers')"
        name="latecomers"
        :help="t('core.production.fields.latecomers-help')"
      >
        <USelect
          v-model="latecomers"
          :items="latecomerItems"
        />
      </UFormField>
    </div>
  </FieldGroup>
</template>
