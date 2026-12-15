// Catalogue text written in Markdown (UI-44) is drawn through MarkdownText, so a screen never shows
// raw asterisks or brackets. Only templates are read: a key passed on from a script is not followed.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from '../lib/paths.ts'
import type { Loaded } from '../lib/load.ts'
import { walk } from './source.ts'
import { catalogue } from './sidebar.ts'

/** Bold, a link, a code span or a list of more than one line: what the small Markdown draws differently. */
export function writtenInMarkdown(text: string): boolean {
  return /\*\*\S|\]\(|`[^`\n]+`/.test(text) || (text.includes('\n') && /^\s*(?:[-*]|\d+[.)])\s+\S/m.test(text))
}

/** Where each t('key') in a template sits: inside a tag's attributes (with the tag's name) or in text. */
export function markdownKeyProblems(source: string, isMarkdown: (key: string) => boolean): { line: number, key: string }[] {
  const start = source.search(/^<template\b/m)
  const end = source.lastIndexOf('</template>')
  if (start < 0 || end < start) return []
  const body = source.slice(start, end)
  const tags = [...body.matchAll(/<([A-Za-z][\w.-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)\/?>/g)].map(m => ({ name: m[1]!, from: m.index!, to: m.index! + m[0].length }))
  const problems: { line: number, key: string }[] = []
  for (const m of body.matchAll(/\$?\bt\(\s*['"]([\w.-]+)['"]/g)) {
    if (!isMarkdown(m[1]!)) continue
    const tag = tags.find(t => t.from <= m.index! && m.index! < t.to)
    if (tag?.name === 'MarkdownText') continue
    problems.push({ line: source.slice(0, start + m.index!).split('\n').length, key: m[1]! })
  }
  return problems
}

export function checkCatalogueMarkdown(modules: Loaded[]): string[] {
  const text: Record<string, string> = Object.assign({}, ...modules.map(m => catalogue(m.found.root)))
  const isMarkdown = (key: string) => writtenInMarkdown(text[key] ?? '')
  return modules.flatMap(m => walk(join(ROOT, m.found.root, 'app'), ['.vue']).flatMap((file) => {
    return markdownKeyProblems(readFileSync(file, 'utf8'), isMarkdown).map(p => `${file.slice(ROOT.length + 1)}:${p.line}: ${p.key} is written in Markdown; draw it with <MarkdownText :text="t('${p.key}')" /> (inline inside a line of text), or put any syntax it shows in backticks (UI-44)`)
  }))
}
