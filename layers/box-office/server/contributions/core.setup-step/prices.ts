// Setup: done once a ticket preset carries a price, or a show has been priced directly.
import { first } from '#kit'

export default {
  to: '/admin/modules/box-office/ticket-presets',
  required: true,
  order: 31, // not-policy: its place on the checklist
  done: async () => !!await first(`SELECT 1 AS one FROM box_office_ticket_presets p, json_each(p.sections) s
    WHERE json_array_length(json_extract(s.value, '$.prices')) > 0 UNION ALL SELECT 1 FROM box_office_prices LIMIT 1`),
}
