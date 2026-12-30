import { Markdown } from '@metacensus/library-ui'

/** Astro hands a React component its children as HTML, so a page passes the Markdown source as `source`. */
export function MarkdownText({ source }: { source: string }) {
  return <Markdown>{source}</Markdown>
}
