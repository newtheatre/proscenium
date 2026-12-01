// The name a printout's PDF is saved under, the same on the server's download and in the browser.

/** The file's name from the printout's title, kept to characters every system accepts. */
export function pdfFileName(title: string): string {
  const plain = title.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\w ,.()&'-]+/g, ' ').replace(/\s+/g, ' ').trim()
  return `${plain.slice(0, 120).trim() || 'Printout'}.pdf` // not-policy: a file name short enough for any system
}
