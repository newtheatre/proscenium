// The shapes of the handler files a manifest names. Each file's default export is one of these.
import type { UnitView } from './unit'
import type { Actor } from './context'

export interface EventRow { id: string, name: string, recordType: string | null, recordId: string | null, payload: Record<string, unknown>, announcedAt: number }
export interface JobInfo {
  id: string
  name: string
  attempts: number
  /** How many times this job has answered "not yet". */
  deferrals: number
  /**
   * Answers "not yet": the unit still commits, then the job is queued again after a pause that
   * grows with each deferral (core.jobs.backoff doubled, at most twelve hours). A deferral is not a
   * failed attempt and never makes the job dead. `reason` is a code, kept as the job's last note.
   */
  defer: (reason: string) => void
}

export type Listener = (event: EventRow, unit: UnitView) => Promise<void> | void
export type JobHandler<P = any> = (payload: P, unit: UnitView, job: JobInfo) => Promise<void> | void
export type TaskHandler = (unit: UnitView, run: { dueAt: number }) => Promise<void> | void
export type FactResolver = ((actor: Actor, record?: { type: string, id: string }) => Promise<boolean | { holds: boolean, until?: number }> | boolean) & {
  /**
   * The accounts that hold the fact now, for one record or for any. Async and pure, never queued.
   * A fact without it cannot be enumerated, and identity's holdersOf says so.
   */
  holders?: (record?: { type: string, id: string }) => Promise<string[]>
  /** The ids of the fact's record type it holds on for the actor now, which a search the fact allowed keeps to (factReach). */
  records?: (actor: Actor) => Promise<string[]>
}

export interface CallOutcome { result: 'succeeded' | 'failed', providerReference?: string, data?: Record<string, unknown> }
export interface CallAttempt { id: string, name: string, reference: string, idempotencyKey: string, at: number }
export interface CallHandler {
  /** Applies a known outcome to the module's records, in the outcome's unit of work. */
  outcome: (unit: UnitView, outcome: CallOutcome, attempt: CallAttempt) => Promise<void> | void
  /** Asks the provider what happened to an attempt with no outcome. 'unknown' tries again later. */
  reconcile: (attempt: CallAttempt) => Promise<CallOutcome | 'unknown'>
  /**
   * The answer in practice, recorded instead of making the call (O1): an outcome, or 'ask-trainee'
   * to wait for the trainee's choice. Without it the call is refused in practice.
   */
  practice?: (attempt: CallAttempt) => Promise<CallOutcome | 'ask-trainee'> | CallOutcome | 'ask-trainee'
}

export const defineListener = (fn: Listener): Listener => fn
export const defineJob = <P = any>(fn: JobHandler<P>): JobHandler<P> => fn
export const defineTask = (fn: TaskHandler): TaskHandler => fn
export const defineFact = (fn: FactResolver, options: Pick<FactResolver, 'holders' | 'records'> = {}): FactResolver =>
  Object.assign(fn, options)
export const defineCall = (handler: CallHandler): CallHandler => handler

/** A handler file loaded when it first runs, not at Worker start (the generated registry's listeners, jobs and tasks). */
export interface LazyHandler { load: () => Promise<{ default: unknown }> }
type Deferred<T> = T | LazyHandler

/** The handler itself, loading its file first if the registry holds it lazily. */
export async function loadHandler<T>(handler: Deferred<T> | undefined): Promise<T | undefined> {
  if (handler && typeof handler === 'object' && 'load' in handler && typeof handler.load === 'function') return (await handler.load()).default as T
  return handler as T | undefined
}

export interface ModuleHandlers {
  listeners?: Record<string, Deferred<Listener>>
  jobs?: Record<string, Deferred<JobHandler>>
  tasks?: Record<string, Deferred<TaskHandler>>
  facts?: Record<string, FactResolver>
  calls?: Record<string, CallHandler>
  /** List sources (server/lists/<name>.ts), keyed <module>.<file>. */
  lists?: Record<string, unknown>
  /** Code contributions: point name, then file name, to the module's export. */
  contributions?: Record<string, Record<string, unknown>>
}
