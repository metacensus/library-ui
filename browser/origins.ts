// The origins playwright.config.ts serves, from the HARNESS_PORT it sets.
const port = Number(process.env.HARNESS_PORT)

/** serve.mjs's harness bundle. */
export const harness = `http://localhost:${port}`
/** serve.mjs's build of site/, the layout components composed in Astro. */
export const site = `http://localhost:${port + 1}`
/** The built sampler. */
export const sampler = `http://localhost:${port + 2}`
