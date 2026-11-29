// The last few requests this page refused or that failed, kept in the browser for a feedback report
// (governance GV-10): method, path without its query, status and time. Never a body or a query.
export interface RecentFailure { method: string, path: string, status: number, at: number }

const KEEP = 10 // not-policy: what a report may carry

export function useRecentFailures() {
  const failures = useState<RecentFailure[]>('core:recent-failures', () => [])
  function remember(method: string, path: string, status: number) {
    if (import.meta.server) return
    failures.value = [...failures.value, { method, path: path.split(/[?#]/)[0] || '/', status, at: Date.now() }].slice(-KEEP)
  }
  return { failures: readonly(failures), remember }
}
