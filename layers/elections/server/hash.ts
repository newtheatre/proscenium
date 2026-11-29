// A SHA-256 hash as hex, for receipt codes and the digest of a count's ballots.
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)) // not-policy: the hash's name
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('') // not-policy: bytes as hex
}
