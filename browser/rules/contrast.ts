import type { Locator } from '@playwright/test'

type Rgb = [number, number, number]

/** The WCAG contrast ratio of two colours as drawn. */
export function contrast(a: Rgb, b: Rgb) {
  const luminance = (rgb: Rgb) => {
    const [r, g, b] = rgb.map((v) => {
      const c = v / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }) as Rgb
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

/** Each colour as drawn, 0 to 255 a channel, however the engine writes it: a
 *  CSS property of the element, such as `color`, or any colour, such as
 *  `var(--mc-card)`, resolved under it. */
export const drawn = (locator: Locator, colours: string[]) =>
  locator.evaluate((el, colours) => {
    const context = document.createElement('canvas').getContext('2d', {
      willReadFrequently: true,
    })!
    const style = getComputedStyle(el)
    const resolve = (colour: string) => {
      if (/^[a-z-]+$/.test(colour) && style.getPropertyValue(colour))
        return style.getPropertyValue(colour)
      const probe = document.createElement('span')
      probe.style.color = colour
      el.append(probe)
      const value = getComputedStyle(probe).color
      probe.remove()
      return value
    }
    return colours.map((colour) => {
      context.clearRect(0, 0, 1, 1)
      context.fillStyle = '#000'
      context.fillStyle = resolve(colour)
      context.fillRect(0, 0, 1, 1)
      return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)] as Rgb
    })
  }, colours)
