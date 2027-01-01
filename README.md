# library-ui

MetaCensus's brand layer and UI tools, published as npm packages from one pnpm workspace:

- [`@metacensus/library-ui`](packages/library-ui): the marks, the brand tokens, the React components, the shared layout and the PDF anchor format.
- [`@metacensus/library-ui-astro`](packages/library-ui-astro): its Astro adapters and the route-inventory integration.

## Develop

```shell
make deps
make browsers
make check
```

`make help` lists the targets. `make sampler` serves the sampler from source, so an edit shows on save; Review desk, its pretend app, is at `/app/`. `make measure-browser` builds, runs the chromium specs with source maps and writes `test-results/browser-measure.json`: each test's duration, retries, status and the source lines it ran, and a table per source file; it prints the lines of this repository's own source that the suite ran as a fraction of the baseline in [`scripts/browser-measure.baseline.json`](scripts/browser-measure.baseline.json), which is what a cut to the suite is judged against; the baseline names the commit it was taken at and is re-measured only when a ruling says so. `node scripts/browser-measure-loss.mjs --remove REGEX` reads that file and prints the own-source lines lost, per file, when the tests whose `file › title` matches REGEX go, with `retained` against the baseline; `--zero [--top N]` lists, longest first, passing tests (not flaky, skipped or failed) that together lose no line, with their ms, so a cut is judged by its joint loss and not by each test's `unique` count. `make packed` builds and type-checks each consumer listed in `CONSUMERS`, in [`scripts/packed.mjs`](scripts/packed.mjs), against both packed packages, as a consumer installs them; CI runs it on every pull request and before each release. A tag `vX.Y.Z` on `main` publishes both packages to npm at `X.Y.Z`; `make release TYPE=patch|minor|major` creates it.

## License

The code is [`AGPL-3.0-only`](LICENSE). The marks in [`packages/library-ui/marks/`](packages/library-ui/marks), and the copy of `mark.svg` in [`marks/`](marks), are not: all rights reserved, with their permitted use in [TRADEMARKS.md](packages/library-ui/TRADEMARKS.md). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md).
