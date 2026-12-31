// A browser's token before another's whose UA string it also carries: Edge,
// Opera and Samsung Internet each name Chrome and Safari too, and Chrome
// names Safari.
const BROWSERS: readonly (readonly [RegExp, string])[] = [
  [/\b(?:Edg|EdgA|EdgiOS)\//, 'Edge'],
  [/\b(?:OPR|OPT|OPiOS)\//, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\b(?:Firefox|FxiOS)\//, 'Firefox'],
  [/\b(?:Chrome|CriOS)\//, 'Chrome'],
  [/\bVersion\/[\d.]+.*\bSafari\//, 'Safari'],
]

// A platform's token before another's it also carries: an iPhone says "like
// Mac OS X", and Android and ChromeOS say Linux. An iPad on iPadOS 13 and later
// asks for the desktop site by default and sends a Mac's UA string, which
// nothing in the string tells apart from a Mac's; it reads as macOS.
const PLATFORMS: readonly (readonly [RegExp, string])[] = [
  [/\bWindows NT\b/, 'Windows'],
  [/\b(?:iPhone|iPod)\b/, 'iOS'],
  [/\biPad\b/, 'iPadOS'],
  [/\bAndroid\b/, 'Android'],
  [/\bCrOS\b/, 'ChromeOS'],
  [/\bMacintosh\b/, 'macOS'],
  [/\bLinux\b/, 'Linux'],
]

const first = (
  table: readonly (readonly [RegExp, string])[],
  userAgent: string,
): string | undefined => table.find(([token]) => token.test(userAgent))?.[1]

/** A device's name from its User-Agent header, its browser and platform, such
 *  as "Chrome on Windows"; empty when either is not recognised. */
export function deviceName(userAgent: string): string {
  const browser = first(BROWSERS, userAgent)
  const platform = first(PLATFORMS, userAgent)
  return browser && platform ? `${browser} on ${platform}` : ''
}

/** Whether a key request came from a network other than its reader's: true
 *  only when `network` and `callerNetwork` are both set and differ. The
 *  contract's KeyRequest satisfies it. */
export const differentNetwork = (request: {
  network?: string
  callerNetwork?: string
}): boolean =>
  Boolean(request.network) &&
  Boolean(request.callerNetwork) &&
  request.network !== request.callerNetwork
