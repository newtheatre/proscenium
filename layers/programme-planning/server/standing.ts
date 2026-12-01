// N7: a told act taken out of a line-up keeps its placement, its core item gone, until it is told.
/** A placement (aliased `pl`) still standing, which every count of where an entry is placed reads. */
export const STANDING = '(pl.line_up_item_id IS NULL OR EXISTS (SELECT 1 FROM core_performance_line_ups lu WHERE lu.id = pl.line_up_item_id))'
