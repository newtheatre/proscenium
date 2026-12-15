// The desk practice's tasks (BO-77): two tickets sold at the desk and paid for, one reserved for its
// buyer to pay later, and a member ticket sold to a practice member and paid for.
import { all, definePracticeChecks } from '#kit'

const any = async (sql: string, ...params: unknown[]) => (await all(sql, ...params)).length > 0

export default definePracticeChecks({
  'card-two': ({ results }) => any(`SELECT 1 FROM box_office_orders o WHERE o.channel IN ('desk', 'phone') AND o.state = 'confirmed' AND o.total_minor > 0
    AND (SELECT count(*) FROM box_office_order_lines l WHERE l.order_id = o.id AND l.kind = 'ticket' AND l.state = 'live' AND l.performance_id = ?) >= 2 LIMIT 1`, results.tonight), // not-policy: the task's two tickets
  'reserve': () => any("SELECT 1 FROM box_office_orders WHERE channel IN ('desk', 'phone') AND state = 'reserved' LIMIT 1"),
  'member-ticket': ({ results }) => any(`SELECT 1 FROM box_office_order_lines l JOIN box_office_orders o ON o.id = l.order_id
    WHERE o.channel IN ('desk', 'phone') AND o.state = 'confirmed' AND l.kind = 'ticket' AND l.state = 'live' AND l.ticket_type_id = ? AND l.performance_id = ? LIMIT 1`, results.memberTicket, results.tonight),
})
