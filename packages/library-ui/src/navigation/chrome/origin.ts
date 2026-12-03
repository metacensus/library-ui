export const onOrigin = (href: string, origin?: string) =>
  origin && href.startsWith('/') ? new URL(href, origin).href : href
