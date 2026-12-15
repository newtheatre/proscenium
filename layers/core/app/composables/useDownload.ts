// A file fetched through `$api`, so a download that asks for a fresh sign-in opens the confirm
// dialogue over the page and then completes, instead of saving the refusal as the file.
export function useDownload() {
  const { $api } = useNuxtApp()

  async function download(href: string, fallbackName: string): Promise<void> {
    let name = fallbackName
    const blob = await $api<Blob>(href as '/api/core/me', {
      responseType: 'blob',
      onResponse({ response }: { response: Response }) {
        name = fileName(response.headers.get('content-disposition')) ?? name
      },
    } as never)
    const url = URL.createObjectURL(blob)
    try {
      Object.assign(document.createElement('a'), { href: url, download: name }).click()
    }
    finally {
      URL.revokeObjectURL(url)
    }
  }

  return { download }
}

/** The file name a Content-Disposition header gives, if any. */
export function fileName(disposition: string | null): string | undefined {
  return disposition?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)?.[1]
}
