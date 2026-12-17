import type { Locator } from '@playwright/test'
import { drawn } from './contrast.js'

/** The share of `fill`'s width its ink colour covers along the middle of a
 *  screenshot, `ink` a colour as `drawn` resolves it. The page reads the
 *  screenshot as a data URL, so a page under a policy needs `img-src data:`. */
export async function inkedShare(fill: Locator, ink: string) {
  const [colour] = await drawn(fill.locator('..'), [ink])
  const png = await fill.screenshot()
  return fill.page().evaluate(
    async ({ data, colour }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${data}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const context = canvas.getContext('2d', { willReadFrequently: true })!
      context.drawImage(image, 0, 0)
      const row = context.getImageData(0, image.height >> 1, image.width, 1)
      let on = 0
      for (let x = 0; x < image.width; x++)
        if (colour.every((c, i) => Math.abs(row.data[x * 4 + i]! - c) < 3)) on++
      return on / image.width
    },
    { data: png.toString('base64'), colour: colour! },
  )
}
