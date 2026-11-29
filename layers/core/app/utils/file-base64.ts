const PIECE = 0x8000 // not-policy: bytes turned into characters at a time, inside the call stack's limit

/** A file's bytes as base64, for a JSON body. */
export async function fileBase64(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let text = ''
  for (let at = 0; at < bytes.length; at += PIECE) text += String.fromCharCode(...bytes.subarray(at, at + PIECE))
  return btoa(text)
}
