/** `href` resolved against `origin` when one is given; absolute hrefs keep their own. */
export const onOrigin = (href: string, origin?: string) =>
  origin ? new URL(href, origin).href : href
