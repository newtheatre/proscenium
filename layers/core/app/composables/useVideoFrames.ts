import { frameSources, type VideoHost } from '../../shared/video'

/** VL5: a page showing VideoPlayer lets those hosts' players frame it, and nothing else. */
export function useVideoFrames(hosts: VideoHost[]): void {
  const policy = frameSources(hosts)
  if (import.meta.server && policy) useResponseHeader('content-security-policy').value = policy
}
