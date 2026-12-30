// An agent's Markdown draws as elements in compact Prose, and nothing in it
// becomes live HTML. Runs against the built `dist`.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Markdown } from '@metacensus/library-ui'

const draw = (source) => renderToStaticMarkup(h(Markdown, null, source))

test('the text sits in a compact Prose', () => {
  assert.match(
    draw('Apple'),
    /^<div class="mc-prose mc-prose-compact mc-markdown">/,
  )
})

test('paragraphs and single line breaks are elements', () => {
  const html = draw('Apple\nBanana\n\nCherry')
  assert.match(html, /<p>Apple<br\/>Banana<\/p><p>Cherry<\/p>/)
})

test('lists, nesting, emphasis and inline code are elements', () => {
  const html = draw(
    '- Apple\n  - Banana\n- Cherry\n\n1. Arm A\n2. Arm B\n\n**bold** *italic* ~~gone~~ `code`',
  )
  assert.match(
    html,
    /<ul><li>Apple<ul><li>Banana<\/li><\/ul><\/li><li>Cherry<\/li><\/ul>/,
  )
  assert.match(html, /<ol><li>Arm A<\/li><li>Arm B<\/li><\/ol>/)
  assert.match(
    html,
    /<strong>bold<\/strong> <em>italic<\/em> <del>gone<\/del> <code>code<\/code>/,
  )
})

test('a table draws its head, body and column alignment', () => {
  const html = draw('| Group | Count |\n| :-- | --: |\n| Group 1 | 4 |')
  assert.match(
    html,
    /<thead><tr><th data-align="left">Group<\/th><th data-align="right">Count<\/th><\/tr><\/thead>/,
  )
  assert.match(
    html,
    /<tbody><tr><td data-align="left">Group 1<\/td><td data-align="right">4<\/td><\/tr><\/tbody>/,
  )
})

test('a fenced block is a pre and code', () => {
  assert.match(
    draw('```\nlet fruit = 1\n```'),
    /<pre><code>let fruit = 1<\/code><\/pre>/,
  )
})

test('raw HTML shows as text and never as an element', () => {
  for (const source of [
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    'a <b>bold</b> word',
  ]) {
    const html = draw(source)
    assert.doesNotMatch(html, /<(script|img|b)[\s>]/, source)
    assert.match(html, /&lt;/, source)
  }
  assert.match(draw('<script>alert(1)</script>'), /&lt;script&gt;/)
})

test('an entity in the source shows as its character', () => {
  assert.match(draw('A &amp; B &lt; C'), /<p>A &amp; B &lt; C<\/p>/)
  assert.doesNotMatch(draw('A &amp; B &lt; C'), /&amp;amp;|&amp;lt;/)
  assert.match(draw('&#65; &#x42; &copy; &bogus;'), /A B \u00a9 &amp;bogus;/)
})

test('an entity for a tag shows as text, not an element', () => {
  const html = draw('&lt;script&gt;alert(1)&lt;/script&gt;')
  assert.doesNotMatch(html, /<script/)
  assert.match(html, /&lt;script&gt;/)
})

test('an unknown or inherited name stays literal', () => {
  assert.match(
    draw('&constructor; &toString;'),
    /&amp;constructor; &amp;toString;/,
  )
})

test('an entity decodes in an image alt, a link label, a table cell and a list item', () => {
  assert.match(draw('![A &amp; B](https://example.com/a.png)'), /A &amp; B/)
  assert.doesNotMatch(
    draw('![A &amp; B](https://example.com/a.png)'),
    /&amp;amp;/,
  )
  const html = draw(
    '[Arm &amp; A](https://example.com)\n\n- Fruit &lt; Cake\n\n| H |\n| -- |\n| a &amp; b |',
  )
  assert.doesNotMatch(html, /&amp;amp;|&amp;lt;/)
  assert.match(html, />Arm &amp; A<\/a>/)
  assert.match(html, /<li>Fruit &lt; Cake<\/li>/)
  assert.match(html, /<td[^>]*>a &amp; b<\/td>/)
})

test('inline code keeps an entity as written', () => {
  assert.match(draw('`a &amp; b`'), /<code>a &amp;amp; b<\/code>/)
})

test('an image shows its alt text', () => {
  const html = draw('![Group 1 chart](https://example.com/a.png)')
  assert.doesNotMatch(html, /<img/)
  assert.match(html, /Group 1 chart/)
})

test('a safe link opens outside the page', () => {
  for (const href of ['https://example.com/a', 'mailto:arm@example.com']) {
    assert.match(
      draw(`[Arm A](${href})`),
      new RegExp(
        `<a href="${href}"[^>]* target="_blank" rel="noopener noreferrer">Arm A</a>`,
      ),
    )
  }
})

test('an unsafe or relative link shows its label with no anchor', () => {
  for (const href of [
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'java&#9;script:alert(1)',
    'data:text/html,x',
    'vbscript:x',
    '/relative',
    'example.com',
  ]) {
    const html = draw(`[Arm A](${href})`)
    assert.doesNotMatch(html, /<a[\s>]/, href)
    assert.match(html, /Arm A/, href)
  }
})

test('Markdown.tsx has no dangerouslySetInnerHTML', () => {
  const source = readFileSync(
    join(
      import.meta.dirname,
      '../packages/library-ui/src/containers/Markdown.tsx',
    ),
    'utf8',
  )
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/)
})

test('a link emits the href that was tested', () => {
  assert.match(
    draw('[Arm A](https://exa\u200bmple.com/a)'),
    /href="https:\/\/exa/,
  )
  assert.doesNotMatch(draw('[Arm A](<https://example.com/a b>)'), /a b/)
})

test('a link definition draws nothing, an ordered list keeps start 0, and a task item shows its box', () => {
  assert.doesNotMatch(
    draw('[ref]: https://example.com\n\nApple'),
    /ref\]|example/,
  )
  assert.match(draw('0. Zero\n1. One'), /<ol start="0">/)
  const html = draw('- [ ] Apple\n- [x] Banana')
  assert.match(html, /<li>\[ \] Apple<\/li><li>\[x\] Banana<\/li>/)
})
