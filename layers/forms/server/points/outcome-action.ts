// Contract for forms.outcome-action: something a module does once a response has taken a move
// (form builder specification, part 4; FB-506), such as issuing the award a nomination was for.
// The form's designer puts the action on a move and says which question's answer fills each thing
// it asks for. Forms runs it in a job after the move has committed, hands it the answers, and
// records that it ran in the same unit of work as whatever the action writes: so everything the
// action adds to the unit happens exactly once. Anything it does outside the unit can repeat, and
// must be keyed by `runId`.
import type { UnitView } from '#kit'
import type { QuestionType, Value } from '../../shared/engine'

export interface ActionInput {
  /** What the action calls this input. Never changes. */
  key: string
  /** The translation key of its name in the builder. */
  label: string
  /** The move cannot be published until a question fills this. */
  required?: boolean
  /** The question types whose answers fit. Any, when left out. */
  types?: QuestionType[]
  /** Filled by a repeating group instead of a question: each field by a question inside it, once per entry. */
  fields?: ActionField[]
}

/** One thing an input filled by a repeating group asks of each entry. */
export interface ActionField { key: string, label: string, required?: boolean, types?: QuestionType[] }

/**
 * One answer handed to an action: as stored, and as the words a person would read. A repeating
 * group's has no value of its own; its `entries` hold each entry's answers by field key, in order.
 */
export interface ActionAnswer { value: Value, text: string, entries?: Record<string, ActionAnswer | undefined>[] }

export interface ActionCall {
  /** One id per run. The same however many times the job is tried. */
  runId: string
  /** By input key. An input nobody mapped, or whose question was not answered, is left out. A special-category answer is never handed over. */
  input: Record<string, ActionAnswer | undefined>
  response: {
    id: string
    reference: string
    formId: string
    /** The account that sent it; null when they were signed out or the form is anonymous. */
    personId: string | null
    /** The record the response is about, when it was answered in a slot. */
    subjectType: string | null
    subjectId: string | null
    decidedAt: number | null
    decisionReason: string | null
  }
  /** Who made the move; null when it was the person themselves, signed out. */
  actorId: string | null
  /** When the move was made. */
  at: number
}

/** What an action would do with a response as it stands, for whoever is about to make the move. */
export interface ActionPreview {
  /** What it would make, a line at a time: a translation key or plain words, and the value in plain words. */
  lines: { label: string, value: string }[]
  /** Things worth knowing before going ahead, in plain words or as translation keys. */
  warnings?: string[]
  /** Why it would not do anything at all, in plain words or as a translation key. The move can still be made. */
  blocked?: string
}

export interface OutcomeAction {
  /** `<module>.<name>`, such as `awards.issue-award`. Never changes. */
  key: string
  /** The translation key of its name in the builder and on a response. */
  label: string
  /** Runs only for responses answered in this slot; elsewhere it is skipped, and the response says so. */
  slot?: string
  inputs: ActionInput[]
  /**
   * Says what `run` would do, without doing it: shown to whoever is about to make the move. It
   * reads only, is handed the answers as they stand now, and may be asked any number of times.
   */
  preview?: (call: Omit<ActionCall, 'runId'>) => Promise<ActionPreview | undefined>
  /**
   * Does the work in the job's unit. A refusal or a throw leaves the run waiting, and the job tries
   * again. Answering `{ skipped }` ends the run as not done, with that reason shown to staff in plain
   * words. Answering `{ record }` names what it made, by type and id, and the response links to it
   * through the type's `core.record-resolver`.
   */
  // eslint-disable-next-line @typescript-eslint/no-invalid-void-type -- an action with nothing to say returns nothing
  run: (unit: UnitView, call: ActionCall) => Promise<{ skipped: string } | { record: [type: string, id: string] } | undefined | void>
}
