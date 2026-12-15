<!-- A venue's details on its page in Admin: name, address and the public text, saved together, with
     Archive or Restore beside Save. `@archive` is awaited, so its button spins until the page is done. -->
<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import type { z } from 'zod'
import { venuePatch } from '../../server/places/input'
import type { Venue, VenueCalls } from '../utils/venue'

const props = defineProps<{ venue: Venue, theatreCountry: string, calls: VenueCalls, onArchive: (archived: boolean) => unknown }>()
const { t } = useT()
const detailsForm = useFormRef('detailsForm')

const details = reactive({ name: '', addressLines: '', locality: '', postcode: '', country: null as string | null, description: '', gettingHere: '', accessInfo: '' })
watch(() => props.venue, (v) => {
  Object.assign(details, {
    name: v.name, addressLines: v.addressLines ?? '', locality: v.locality ?? '', postcode: v.postcode ?? '',
    country: v.country ?? props.theatreCountry ?? null, description: v.description ?? '', gettingHere: v.gettingHere ?? '', accessInfo: v.accessInfo ?? '',
  })
}, { immediate: true })
// The form hands over what the schema made of the values, which is what the route expects.
const save = (event: FormSubmitEvent<z.output<typeof venuePatch>>) => props.calls.run(() => props.calls.api('', 'PATCH', event.data), t('core.venue.saved'))
</script>

<template>
  <PageSection :title="t('core.venue.details')">
    <UForm
      id="venue-details"
      ref="detailsForm"
      :schema="venuePatch"
      :state="details"
      class="space-y-4"
      novalidate
      @submit="save"
    >
      <UFormField
        name="name"
        :label="t('core.venue.name')"
        required
      >
        <UInput
          v-model="details.name"
          maxlength="120"
        />
      </UFormField>
      <UFormField
        name="addressLines"
        :label="t('core.venue.address')"
        :hint="t('core.form.optional')"
      >
        <UTextarea
          v-model="details.addressLines"
          :rows="2"
          maxlength="300"
        />
      </UFormField>
      <div class="grid gap-4 sm:grid-cols-3">
        <UFormField
          name="locality"
          :label="t('core.venue.town-or-city')"
          :hint="t('core.form.optional')"
        >
          <UInput
            v-model="details.locality"
            maxlength="120"
          />
        </UFormField>
        <UFormField
          name="postcode"
          :label="t('core.venue.postcode')"
          :hint="t('core.form.optional')"
        >
          <UInput
            v-model="details.postcode"
            maxlength="20"
          />
        </UFormField>
        <UFormField
          name="country"
          :label="t('core.venue.country')"
          :hint="t('core.form.optional')"
        >
          <FieldCountry v-model="details.country" />
        </UFormField>
      </div>
      <UFormField
        name="description"
        :label="t('core.venue.about-the-venue')"
        :hint="t('core.form.optional')"
        :help="t('core.venue.help-shown-on-the')"
      >
        <UTextarea
          v-model="details.description"
          :rows="4"
          maxlength="4000"
        />
      </UFormField>
      <UFormField
        name="gettingHere"
        :label="t('core.venue.getting-here')"
        :hint="t('core.form.optional')"
        :help="t('core.venue.help-public-transport-parking')"
      >
        <UTextarea
          v-model="details.gettingHere"
          :rows="3"
          maxlength="4000"
        />
      </UFormField>
      <UFormField
        name="accessInfo"
        :label="t('core.venue.access')"
        :hint="t('core.form.optional')"
        :help="t('core.venue.help-what-to-expect')"
      >
        <UTextarea
          v-model="details.accessInfo"
          :rows="3"
          maxlength="4000"
        />
      </UFormField>
    </UForm>
    <template #footer>
      <UButton
        v-if="venue.archived"
        :label="t('core.venue.restore-venue')"
        color="neutral"
        variant="outline"
        icon="i-lucide-archive-restore"
        loading-auto
        @click="onArchive(false)"
      />
      <UButton
        v-else
        :label="t('core.venue.archive-venue')"
        color="neutral"
        variant="outline"
        icon="i-lucide-archive"
        loading-auto
        @click="onArchive(true)"
      />
      <UButton
        type="submit"
        form="venue-details"
        :loading="detailsForm?.loading"
        :label="t('core.venue.save-venue')"
      />
    </template>
  </PageSection>
</template>
