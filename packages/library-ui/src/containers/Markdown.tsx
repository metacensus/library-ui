import { lexer, type Token, type Tokens } from 'marked'
import { Fragment, useMemo, type HTMLAttributes, type ReactNode } from 'react'
import { Prose } from './Prose.js'

type MarkdownProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** The Markdown source. Raw HTML in it is drawn as text. */
  children: string
  as?: 'div' | 'article' | 'section'
}

// Only these schemes open; the test is on the value with whitespace and
// control characters removed, so `java\tscript:` is not one of them.
// eslint-disable-next-line no-control-regex
const STRIPPED = /[\u0000-\u0020\u007f-\u009f]/g
const SAFE = /^(https?:|mailto:)/i

const safeHref = (href: string) => {
  const stripped = href.replace(STRIPPED, '')
  return SAFE.test(stripped) ? stripped : undefined
}

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  copy: '\u00a9',
  reg: '\u00ae',
  hellip: '\u2026',
  ndash: '\u2013',
  mdash: '\u2014',
}

/** An entity in the source shows as the character it names; an unknown one stays as written. */
const decode = (text: string) =>
  text.replace(
    /&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi,
    (whole, dec, hex, name) => {
      const code = dec ? Number(dec) : hex ? parseInt(hex, 16) : undefined
      if (code === undefined)
        return Object.hasOwn(NAMED, name as string)
          ? NAMED[name as string]!
          : whole
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : whole
    },
  )

/** A token this file does not draw degrades to its source text. */
const raw = (token: Token, key: number): ReactNode => (
  <Fragment key={key}>{token.raw}</Fragment>
)

function inline(tokens: Token[] | undefined): ReactNode[] {
  return (tokens ?? []).map((token, key): ReactNode => {
    switch (token.type) {
      case 'text':
      case 'escape': {
        const { tokens: nested, text } = token as Tokens.Text
        return (
          <Fragment key={key}>
            {nested ? inline(nested) : decode(text)}
          </Fragment>
        )
      }
      case 'strong':
        return (
          <strong key={key}>{inline((token as Tokens.Strong).tokens)}</strong>
        )
      case 'em':
        return <em key={key}>{inline((token as Tokens.Em).tokens)}</em>
      case 'del':
        return <del key={key}>{inline((token as Tokens.Del).tokens)}</del>
      case 'codespan':
        return <code key={key}>{(token as Tokens.Codespan).text}</code>
      case 'br':
        return <br key={key} />
      case 'image':
        return (
          <Fragment key={key}>{decode((token as Tokens.Image).text)}</Fragment>
        )
      case 'link': {
        const { href: written, tokens: label } = token as Tokens.Link
        const href = safeHref(written)
        if (href === undefined)
          return <Fragment key={key}>{inline(label)}</Fragment>
        return (
          <a key={key} href={href} target="_blank" rel="noopener noreferrer">
            {inline(label)}
          </a>
        )
      }
      default:
        return raw(token, key)
    }
  })
}

function item(token: Tokens.ListItem, key: number): ReactNode {
  return <li key={key}>{block(token.tokens)}</li>
}

function block(tokens: Token[] | undefined): ReactNode[] {
  return (tokens ?? []).flatMap((token, key): ReactNode[] => {
    switch (token.type) {
      case 'space':
      case 'def':
        return []
      case 'checkbox':
        // A task item's box, as the text it was written.
        return [<Fragment key={key}>{token.raw}</Fragment>]
      case 'paragraph':
        return [<p key={key}>{inline((token as Tokens.Paragraph).tokens)}</p>]
      case 'text': {
        // A tight list item holds its text with no paragraph around it.
        const { tokens: nested, text } = token as Tokens.Text
        return [
          <Fragment key={key}>
            {nested ? inline(nested) : decode(text)}
          </Fragment>,
        ]
      }
      case 'heading': {
        const { depth, tokens: content } = token as Tokens.Heading
        const Tag = `h${Math.min(Math.max(depth, 1), 6)}` as 'h1'
        return [<Tag key={key}>{inline(content)}</Tag>]
      }
      case 'code':
        return [
          <pre key={key}>
            <code>{(token as Tokens.Code).text}</code>
          </pre>,
        ]
      case 'hr':
        return [<hr key={key} />]
      case 'blockquote':
        return [
          <blockquote key={key}>
            {block((token as Tokens.Blockquote).tokens)}
          </blockquote>,
        ]
      case 'list': {
        const { ordered, start, items } = token as Tokens.List
        const Tag = ordered ? 'ol' : 'ul'
        return [
          <Tag
            key={key}
            start={ordered && start !== 1 ? start || 0 : undefined}
          >
            {items.map(item)}
          </Tag>,
        ]
      }
      case 'table': {
        const { header, rows, align } = token as Tokens.Table
        const cell = (c: Tokens.TableCell, i: number, Tag: 'th' | 'td') => (
          <Tag key={i} data-align={align[i] ?? undefined}>
            {inline(c.tokens)}
          </Tag>
        )
        return [
          <table key={key}>
            <thead>
              <tr>{header.map((c, i) => cell(c, i, 'th'))}</tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr key={r}>{row.map((c, i) => cell(c, i, 'td'))}</tr>
              ))}
            </tbody>
          </table>,
        ]
      }
      default:
        return [<p key={key}>{token.raw}</p>]
    }
  })
}

/**
 * An agent's text as Markdown, in compact Prose: paragraphs, lists, emphasis,
 * tables, code and links. Raw HTML is never drawn as elements: the renderer
 * walks the lexer's tokens, and a token it does not draw shows as its source
 * text. A link opens only for `http:`, `https:` and `mailto:`, outside the
 * page; any other href shows its label alone.
 */
export function Markdown({ as, children, className, ...props }: MarkdownProps) {
  const tokens = useMemo(
    () => lexer(children, { gfm: true, breaks: true }),
    [children],
  )
  return (
    <Prose
      as={as}
      size="compact"
      className={className ? `mc-markdown ${className}` : 'mc-markdown'}
      {...props}
    >
      {block(tokens)}
    </Prose>
  )
}
