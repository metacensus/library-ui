// A sitemap endpoint's body: each path resolved against the site's origin.

/** @param {string} text */
const escape = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

/**
 * @param {URL | string | undefined} site Astro's `site`, the canonical origin.
 * @param {string[]} paths Each page's path, its base included.
 * @returns {Response}
 */
export function sitemapXml(site, paths) {
  if (!site)
    throw new Error('sitemapXml needs the site: set `site` in astro.config')
  return new globalThis.Response(
    [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
      ...paths.map(
        (path) =>
          `  <url><loc>${escape(String(new globalThis.URL(path, site)))}</loc></url>`,
      ),
      `</urlset>`,
      ``,
    ].join('\n'),
    { headers: { 'Content-Type': 'application/xml' } },
  )
}
