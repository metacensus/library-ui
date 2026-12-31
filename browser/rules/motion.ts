import { expect, test, type Locator, type Page } from '@playwright/test'

/** The two ways motion stops: the viewer's `.still`, and the OS's reduced
 *  motion read by the media query, with no script to set `.still`. */
export const STOPS = ['still', 'reduce'] as const

/** Runs `check` once under each stop, then lets motion run again. */
export async function stops(
  page: Page,
  check: (stop: (typeof STOPS)[number]) => Promise<void>,
) {
  for (const stop of STOPS)
    await test.step(`under ${stop}`, async () => {
      await page.emulateMedia({
        reducedMotion: stop === 'reduce' ? 'reduce' : 'no-preference',
      })
      await page.evaluate(
        (still) => document.documentElement.classList.toggle('still', still),
        stop === 'still',
      )
      await check(stop)
    })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.evaluate(() => document.documentElement.classList.remove('still'))
}

/** Holds every animation running in `locator` at its start, and expects it to
 *  move nothing there: no translate, scale, transform or filter off rest, so
 *  what remains is a fade. Fails on a locator with nothing running. */
export async function expectFadeOnly(locator: Locator) {
  // WebKit can start a just-shown element's animation a frame late: with
  // none yet, it is read again two frames on.
  await locator.evaluateAll(async (elements) => {
    const any = () =>
      elements
        .flatMap((el) => el.getAnimations({ subtree: true }))
        .some((animation) => animation.timeline === document.timeline)
    if (!any())
      await new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r)),
      )
  })
  const { running, moved } = await locator.evaluateAll((elements) => {
    const rest: Record<string, string[]> = {
      translate: ['none', '0px', '0%', '0px 0px', '0px 0%'],
      scale: ['none', '1', '1 1'],
      transform: ['none', 'matrix(1, 0, 0, 1, 0, 0)'],
      filter: ['none', 'blur(0px)'],
    }
    // One a scroll drives is no entrance.
    const animations = elements
      .flatMap((el) => el.getAnimations({ subtree: true }))
      .filter((animation) => animation.timeline === document.timeline)
    for (const animation of animations) {
      animation.pause()
      animation.currentTime = 0
    }
    const targets = new Set<Element>(elements)
    for (const animation of animations) {
      const target = (animation.effect as KeyframeEffect | null)?.target
      if (target) targets.add(target)
    }
    const moved = [...targets].flatMap((target) => {
      const style = getComputedStyle(target)
      return Object.entries(rest)
        .map(([property, values]) => {
          const value = style.getPropertyValue(property)
          return values.includes(value)
            ? ''
            : `${target.className} ${property}: ${value}`
        })
        .filter(Boolean)
    })
    for (const animation of animations) animation.play()
    return { running: animations.length, moved }
  })
  expect(running, 'animations running').toBeGreaterThan(0)
  expect(moved).toEqual([])
}

/** Expects `locator` to land at once, as it does after a key press: no
 *  animation in it lasts or waits, and none of its own durations or delays
 *  is more than 0. */
export async function expectInstant(locator: Locator) {
  const timed = await locator.evaluateAll((elements) => [
    ...elements
      .flatMap((el) => el.getAnimations({ subtree: true }))
      .filter((animation) => animation.timeline === document.timeline)
      .map((animation) => animation.effect!.getComputedTiming())
      .filter(({ endTime }) => Number(endTime) > 0)
      .map(({ endTime }) => `an animation ending at ${endTime}ms`),
    ...elements.flatMap((el) => {
      const style = getComputedStyle(el)
      return [
        style.animationDuration,
        style.animationDelay,
        style.transitionDuration,
        style.transitionDelay,
      ]
        .flatMap((times) => times.split(', '))
        .filter((time) => parseFloat(time) > 0)
        .map((time) => `${el.className}: ${time}`)
    }),
  ])
  expect(timed).toEqual([])
}

/** Expects every animation running in `locator` to have ended, its delay
 *  included, by `ms`. Fails on a locator with nothing running. */
export async function expectWithin(locator: Locator, ms: number) {
  const ends = await locator.evaluateAll((elements) =>
    elements
      .flatMap((el) => el.getAnimations({ subtree: true }))
      .filter((animation) => animation.timeline === document.timeline)
      .map((animation) =>
        Number(animation.effect!.getComputedTiming().endTime),
      ),
  )
  expect(ends.length, 'animations running').toBeGreaterThan(0)
  expect(Math.max(...ends)).toBeLessThanOrEqual(ms)
}

/** Expects `locator` to grow from the point React Aria anchors it to its
 *  trigger at, `--trigger-anchor-point`. */
export async function expectOrigin(locator: Locator) {
  const [origin, anchor] = await locator.evaluate((el) => {
    const style = getComputedStyle(el)
    const point = (value: string) => value.trim().split(/\s+/).map(parseFloat)
    return [
      point(style.transformOrigin),
      point(style.getPropertyValue('--trigger-anchor-point')),
    ]
  })
  expect(anchor).toHaveLength(2)
  expect(origin[0]).toBeCloseTo(anchor[0]!, 0)
  expect(origin[1]).toBeCloseTo(anchor[1]!, 0)
}

/** Resolves once every animation on the page that ends in time has ended.
 *  One a scroll drives ends only at the scroll's end. */
export const landed = (page: Page) =>
  page.evaluate(async () => {
    // WebKit can start a just-shown element's animation a frame late.
    await new Promise((r) =>
      requestAnimationFrame(() => requestAnimationFrame(r)),
    )
    await Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.timeline === document.timeline &&
            animation.effect?.getComputedTiming().endTime !== Infinity,
        )
        // eslint-disable-next-line no-restricted-syntax -- a cancelled animation has landed as much as it will
        .map((animation) => animation.finished.catch(() => {})),
    )
  })

/** Resolves once `locator`, a surface React Aria places, has grown in whole:
 *  placed, not entering, opaque, unscaled, and running nothing. React Aria
 *  sets `data-placement` once it has placed the surface, and only then starts
 *  its grow. */
export const whole = (locator: Locator) =>
  expect
    .poll(() =>
      locator.evaluate((el) => {
        const style = getComputedStyle(el)
        return [
          el.hasAttribute('data-placement') ? 'placed' : 'unplaced',
          el.hasAttribute('data-entering') ? 'entering' : 'entered',
          style.opacity,
          style.scale,
          el.getAnimations().length,
        ].join(' ')
      }),
    )
    .toBe('placed entered 1 none 0')

/** Draws each entrance and exit in `selector` out over 10s, until the undo it
 *  resolves to runs, so a runner slow enough to raise an animation's start
 *  with its end, past where `hold` can catch it, still reads it running. The
 *  undo also ends each drawn-out transition, which keeps the duration it
 *  started with; an animation takes its own back. It reads the duration
 *  tokens, so a literal duration is not drawn out. */
export const slow = async (page: Page, selector: string) => {
  const tag = await page.addStyleTag({
    content: `${selector} { --mc-duration-enter: 10s !important; --mc-duration-exit: 10s !important }`,
  })
  return () =>
    tag.evaluate((el) => {
      ;(el as Element).remove()
      for (const animation of document.getAnimations())
        if (
          animation instanceof CSSTransition &&
          Number(animation.effect?.getTiming().duration) >= 10_000
        )
          animation.finish()
    })
}

/** Holds every animation and transition on the page at its start, as it
 *  starts, until `release`, so a slow page cannot end one before it is read. */
export const hold = (page: Page) =>
  page.evaluate(() => {
    const pause = (event: Event) => {
      for (const animation of (event.target as Element).getAnimations())
        animation.pause()
    }
    ;(window as { mcHold?: typeof pause }).mcHold = pause
    for (const type of ['animationstart', 'transitionrun'])
      document.addEventListener(type, pause, true)
  })

/** Ends `hold`, and lets every animation it held run on. */
export const release = (page: Page) =>
  page.evaluate(() => {
    const pause = (window as { mcHold?: (event: Event) => void }).mcHold
    if (pause)
      for (const type of ['animationstart', 'transitionrun'])
        document.removeEventListener(type, pause, true)
    for (const animation of document.getAnimations()) animation.play()
  })

/** Each property `locator` transitions, with its duration in ms. Read as a
 *  duration, not a running transition: a slow runner can see one end before
 *  it is read. */
export const transitions = (locator: Locator) =>
  locator.evaluate((el) => {
    const style = getComputedStyle(el)
    const durations = style.transitionDuration.split(', ')
    return Object.fromEntries(
      style.transitionProperty
        .split(', ')
        .map((property, i) => [
          property,
          parseFloat(durations[i % durations.length]!) * 1000,
        ]),
    )
  })
