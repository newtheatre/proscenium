// The transport Stream's API is called through (server/stream.ts). Reads and the few writes there need
// no attempt and outcome of their own: each is safe to repeat or is followed by the next state read.
export type StreamFetch = (input: string, init?: RequestInit) => Promise<Response>

export const streamFetch: StreamFetch = (input, init) => fetch(input, init)
