<!-- One part of the house on Choose tickets: its ticket types, the ones the visitor can book first, then
     those they need something for under Other tickets, each with a stepper big enough for a thumb. -->
<script setup lang="ts">
import type { ButtonProps } from '@nuxt/ui'
import { chooseKey, injectChooseTickets, type ChooseBand, type ChooseType } from '../composables/useChooseTickets'

const props = defineProps<{ band: ChooseBand }>()

const { t } = useT()
const { viewer } = useViewer()
const { data, here, counts, savingOn, promoPrice, mostOf, atMost, price, seatsNote, typing, forFriends, firstTyped, takesReferences, friendsNote } = injectChooseTickets()

// The types the visitor can book now, in the theatre's order; then the ones they need something for
// (a membership, the access scheme), under Other tickets.
const own = computed(() => props.band.types.filter(type => !type.unmet))
// The Other tickets heading goes over choices only: a line that just says how to qualify reads as itself.
const rows = computed(() => {
  const other = props.band.types.filter(type => !!type.unmet)
  const headed = own.value.length > 0 && other.some(type => typing(type))
  return [...own.value.map(type => ({ type, otherStart: false })), ...other.map((type, i) => ({ type, otherStart: i === 0 && headed }))]
})
// What to do about a price that cannot be chosen: the source's way to put it right, or signing in.
const remedyOf = (type: ChooseType) => type.remedy ?? (type.unmet && !type.unmetHelp && !viewer.value.signedIn ? { label: t('box-office.book.sign-in'), to: `/sign-in?next=${encodeURIComponent(here.value)}` } : undefined)
// A link the source gives for someone who could qualify, which comes back here afterwards.
const helpLink = (help: string) => `${help}${help.includes('?') ? '&' : '?'}next=${encodeURIComponent(here.value)}`
// With one type to book there is no need to name it.
const alone = (type: ChooseType) => own.value.length === 1 && !type.unmet
function labelOf(type: ChooseType): string {
  const amount = savingOn(props.band.bandId, type).with ?? type.amountMinor
  return alone(type) ? t('box-office.book.only-type', { price: price(amount) }) : t('box-office.book.type', { type: type.name, price: price(amount) })
}
// An automatic offer is named under the price it brings; a code's saving is named by the code box.
const offerNote = (type: ChooseType) => (type.offer && promoPrice(props.band.bandId, type.ticketTypeId) === undefined ? type.offer.label : '')
// What a row says under its name: how to qualify or what to bring, and the limit once it is reached.
const noteOf = (type: ChooseType) => [
  offerNote(type),
  typing(type) ? type.reference!.label : (type.proofNote ?? (type.needsPaidTicket ? t('box-office.book.needs-paid') : '')),
  atMost(props.band.bandId, type) ? t('box-office.book.most', { count: type.most! }) : '',
  forFriends(type) && (counts.value[chooseKey(props.band.bandId, type.ticketTypeId)] ?? 0) >= Math.max(type.own!, 1) ? friendsNote(type) : '',
].filter(Boolean).join(' ') || undefined
// Nuxt UI passes the stepper's button props through, attributes included; its type lists props only.
const named = (label: string) => ({ 'aria-label': label }) as unknown as ButtonProps
// The stepper's buttons, named for the type ("Add a Full price ticket"), or plainly when there is one type.
const stepLabel = (type: ChooseType, way: 'add' | 'remove') => (alone(type) ? t(`box-office.book.${way}-ticket`) : t(`box-office.book.${way}`, { type: type.name }))
</script>

<template>
  <section
    class="space-y-3"
  >
    <div
      v-if="data!.bands.length > 1"
      class="flex flex-wrap items-baseline gap-x-3"
    >
      <h2 class="text-lg font-semibold">
        {{ band.name }}
      </h2>
      <span
        v-if="!band.soldOut && seatsNote(band.seats)"
        class="text-sm text-muted"
      >{{ seatsNote(band.seats) }}</span>
    </div>
    <p
      v-if="band.soldOut"
      class="text-sm text-muted"
    >
      {{ data!.bands.length > 1 ? t('box-office.book.sold-out') : t('box-office.book.all-sold-out') }}
    </p>
    <template v-else>
      <template
        v-for="{ type, otherStart } in rows"
        :key="type.ticketTypeId"
      >
        <h3
          v-if="otherStart"
          class="pt-2 text-sm font-medium text-muted"
        >
          {{ t('box-office.book.other-tickets') }}
        </h3>
        <!-- A type the visitor cannot have and cannot qualify for here is one line, saying how they might. -->
        <p
          v-if="type.unmet && !typing(type)"
          class="text-sm"
        >
          <ULink
            v-if="type.unmetHelp"
            :to="helpLink(type.unmetHelp)"
            class="text-primary underline"
          >
            {{ type.unmet }}
          </ULink>
          <template v-else>
            <span class="font-medium">{{ type.name }}</span>: <span class="text-muted">{{ type.unmet }}</span>
          </template>
          <template v-if="remedyOf(type)">
            {{ ' ' }}<ULink
              :to="remedyOf(type)!.to"
              class="text-primary underline"
            >
              {{ remedyOf(type)!.label }}
            </ULink>
          </template>
        </p>
        <!-- One row a ticket: what it is and costs on the left, its stepper on the right, big enough for a thumb. -->
        <div
          v-else
          class="space-y-2"
        >
          <UFormField
            :label="labelOf(type)"
            :description="noteOf(type)"
            orientation="horizontal"
            size="lg"
            :ui="{ root: 'items-center gap-4', wrapper: 'min-w-0', container: 'w-36 shrink-0' }"
          >
            <template #label>
              {{ labelOf(type) }}
              <s
                v-if="savingOn(band.bandId, type).with !== undefined"
                class="ms-1 font-normal text-muted"
              ><span class="sr-only">{{ t('box-office.book.was') }} </span>{{ price(type.amountMinor) }}</s>
            </template>
            <FieldNumber
              v-model="counts[chooseKey(band.bandId, type.ticketTypeId)]"
              :min="0"
              :max="mostOf(band.bandId, type)"
              :default-value="0"
              size="xl"
              :increment="named(stepLabel(type, 'add'))"
              :decrement="named(stepLabel(type, 'remove'))"
              :ui="{ root: 'w-full', increment: '[&_button:disabled]:opacity-40', decrement: '[&_button:disabled]:opacity-40' }"
            />
          </UFormField>
          <BoxOfficeChooseReferences
            v-if="takesReferences(type) && (counts[chooseKey(band.bandId, type.ticketTypeId)] ?? 0) > firstTyped(type)"
            :band-id="band.bandId"
            :type="type"
          />
        </div>
      </template>
    </template>
  </section>
</template>
