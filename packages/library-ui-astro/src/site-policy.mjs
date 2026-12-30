// Fails the build when a built page breaks the site policy: its CSP <meta>
// leaves an inline script or style unhashed or a fetch, form or default source
// beyond 'self'; it carries an inline handler, or a style attribute the site
// does not allow; or axe finds a serious or critical WCAG 2.2 AA violation.
// jsdom lays nothing out, so axe reports contrast as incomplete here; contrast
// is a browser test's.
import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import axe from 'axe-core'
import { JSDOM, VirtualConsole } from 'jsdom'

const SELF_ONLY = ['default-src', 'connect-src', 'form-action']
const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
// Data blocks, which no browser runs; every other inline script is hashed.
const DATA_TYPES = ['application/ld+json', 'application/json']

/**
 * @param {object} [options]
 * @param {boolean} [options.styleAttributes] Whether a page may carry `style`
 *   attributes, which its policy must then allow through `style-src-attr`.
 * @returns {import("astro").AstroIntegration}
 */
export default function sitePolicy({ styleAttributes = false } = {}) {
  return {
    name: 'site-policy',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const root = fileURLToPath(dir)
        const pages = (
          await readdir(root, { recursive: true, encoding: 'utf8' })
        )
          .filter((path) => path.endsWith('.html'))
          .sort()
        if (!pages.length) {
          throw new Error(`site-policy found no built page in ${root}`)
        }
        const failures = []
        for (const page of pages) {
          const html = await readFile(join(root, page), 'utf8')
          for (const problem of await problemsIn(html, styleAttributes)) {
            failures.push(`${page}: ${problem}`)
          }
        }
        if (failures.length) {
          throw new Error(
            `A built page breaks the site policy:\n${failures.join('\n')}`,
          )
        }
      },
    },
  }
}

/** @param {string} source */
const sha256 = (source) =>
  `'sha256-${createHash('sha256').update(source).digest('base64')}'`

/**
 * Each way a page breaks the policy, in words.
 * @param {string} html
 * @param {boolean} styleAttributes
 */
async function problemsIn(html, styleAttributes) {
  const { window } = new JSDOM(html, {
    runScripts: 'outside-only',
    virtualConsole: new VirtualConsole(),
  })
  const { document } = window
  const policy = new Map(
    (
      document
        .querySelector('meta[http-equiv="content-security-policy" i]')
        ?.getAttribute('content') ?? ''
    )
      .split(';')
      .map((directive) => directive.trim().split(/\s+/))
      .filter(([name]) => name)
      .map(([name, ...sources]) => [name.toLowerCase(), sources]),
  )
  const allows = (directive, source) =>
    (policy.get(directive) ?? []).includes(source)
  const problems = []

  for (const name of SELF_ONLY) {
    const sources = policy.get(name) ?? []
    if (sources.join(' ') !== "'self'") {
      problems.push(`${name} is ${sources.join(' ') || 'unset'}, not 'self'`)
    }
  }
  for (const script of document.querySelectorAll('script:not([src])')) {
    const type = (script.getAttribute('type') ?? '').trim().toLowerCase()
    if (
      !DATA_TYPES.includes(type) &&
      !allows('script-src', sha256(script.textContent ?? ''))
    ) {
      problems.push('an inline script is not hashed in script-src')
    }
  }
  for (const style of document.querySelectorAll('style')) {
    if (!allows('style-src', sha256(style.textContent ?? ''))) {
      problems.push('an inline style is not hashed in style-src')
    }
  }
  for (const element of document.querySelectorAll('*')) {
    const tag = element.tagName.toLowerCase()
    for (const name of element.getAttributeNames()) {
      if (name.startsWith('on')) {
        problems.push(`${tag}[${name}] is an inline handler`)
      } else if (name === 'style' && !styleAttributes) {
        problems.push(`${tag}[style] is a style attribute`)
      } else if (
        name === 'style' &&
        !allows('style-src-attr', "'unsafe-inline'")
      ) {
        problems.push(`${tag}[style] is not allowed by style-src-attr`)
      }
    }
  }

  window.eval(axe.source)
  /** @type {import("axe-core").AxeResults} */
  const results = await window.eval(
    `axe.run(document, { runOnly: ${JSON.stringify(WCAG_22_AA)} })`,
  )
  for (const violation of results.violations) {
    if (violation.impact === 'serious' || violation.impact === 'critical') {
      const targets = violation.nodes.map((node) => node.target.join(' '))
      problems.push(`axe ${violation.id} at ${targets.join(', ')}`)
    }
  }
  window.close()
  return problems
}
