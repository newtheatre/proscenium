// Sends a file straight from the browser to a one-time upload address (VD1), reporting progress as a
// share from 0 to 1. Answers whether the address took it.
export function sendFile(url: string, file: File, progress: (share: number) => void = () => {}): Promise<boolean> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest()
    const body = new FormData()
    body.append('file', file)
    request.upload.onprogress = e => e.lengthComputable && progress(e.loaded / e.total)
    request.onload = () => resolve(request.status >= 200 && request.status < 300) // not-policy: HTTP success
    request.onerror = () => resolve(false)
    request.open('POST', url)
    request.send(body)
  })
}
