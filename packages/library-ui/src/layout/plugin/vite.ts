import type { Plugin } from 'vite'

export interface BoundaryOptions {
  /** The absolute, symlink-free directory whose modules the guard checks. */
  from: string
  /** What `from` must not import: an absolute directory, or a package name, which also forbids its subpaths. */
  forbid: readonly string[]
}

const slashed = (path: string) => path.replace(/\\/g, '/').replace(/\/+$/, '')
const bare = (id: string) =>
  slashed(id.replace(/^\0/, '').replace(/[?#].*$/, ''))
const within = (path: string, directory: string) =>
  path === directory || path.startsWith(`${directory}/`)

/** The build guard: fails a build in which a module under `from` imports a module under a forbidden directory, or a forbidden package. A host's build and a plugin's each run it, the plugin's forbidding the host's code and the host's forbidding the plugin's internals, so neither reaches into the other and each stays buildable alone. */
export function pluginGuard({ from, forbid }: BoundaryOptions): Plugin {
  const root = slashed(from)
  const forbidden = forbid.map(slashed)
  const crosses = (id: string) =>
    forbidden.some(
      (entry) =>
        within(id, entry) ||
        (!entry.startsWith('/') && id.includes(`/node_modules/${entry}/`)),
    )
  return {
    name: 'plugin-guard',
    moduleParsed(module) {
      const importer = bare(module.id)
      if (!within(importer, root)) return
      for (const id of [
        ...module.importedIds,
        ...module.dynamicallyImportedIds,
      ]) {
        if (crosses(bare(id)))
          this.error(
            `${importer} imports ${id}, which lies across the boundary`,
          )
      }
    },
  }
}
