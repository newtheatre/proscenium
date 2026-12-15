// Where a call's entry is in its form's own stages (PP-36), read beside the entry in the same statement:
// the response it was made from, while it is sent, and that stage's name in the version it answered.
const SENT = (ref: string) => `${ref} LIKE 'forms:response:%' AND r.id = substr(${ref}, 16) AND r.state = 'submitted'`

/** The stage's kind, such as `returned` while the proposal is back with its proposer; null for an entry not from the call. */
export const stageKindSql = (ref: string) => `(SELECT r.stage_kind FROM forms_responses r WHERE ${SENT(ref)})`

/** The stage's name as the form calls it, such as "Shortlisted". */
export const stageNameSql = (ref: string) => `(SELECT json_extract(s.value, '$.name') FROM forms_responses r JOIN forms_versions v ON v.id = r.version_id
  JOIN json_each(v.definition, '$.workflow.stages') s ON json_extract(s.value, '$.key') = r.stage_key WHERE ${SENT(ref)})`

/** Both, as `stageName` and `stageKind`, for a statement over the entries aliased `alias`. */
export const stageColumns = (alias: string) => `${stageNameSql(`${alias}.source_ref`)} AS stageName, ${stageKindSql(`${alias}.source_ref`)} AS stageKind`
