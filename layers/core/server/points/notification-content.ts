// Contract for core.notification-content (N1): the subject and body of a message whose words a
// person wrote, read at send time from the ids in its payload. A throw is a failed attempt, retried.
export interface ResolvedWording {
  subject: string
  body: string
  /** The line a mail client shows after the subject; email only. */
  preheader?: string
  /** Text values the body uses, over the payload's, such as a recipient's first name. */
  values?: Record<string, string>
  /** What each `{{ image name }}` paragraph draws: a public https address and its description. */
  images?: Record<string, { url: string, alt: string }>
}

export interface NotificationContent {
  /** The words for one message, or null when what it is about has gone, which skips the message. */
  resolve: (input: { typeKey: string, payload: Record<string, string>, accountId: string | null, locale: string }) => Promise<ResolvedWording | null>
}
