# library-ui

MetaCensus's brand layer and UI tools, published as npm packages from one npm workspace:

- [`@metacensus/library-ui`](packages/library-ui): the marks, the brand tokens, the React components, the shared layout and the PDF anchor format.
- [`@metacensus/library-ui-astro`](packages/library-ui-astro): its Astro adapters and the route-inventory integration.

## Develop

```shell
make deps
make browsers
make check
```

`make help` lists the targets. A tag `vX.Y.Z` on `main` publishes both packages to npm at `X.Y.Z`; `make release TYPE=patch|minor|major` creates it.

## License

The code is [`AGPL-3.0-only`](LICENSE). The marks in [`packages/library-ui/marks/`](packages/library-ui/marks), and the copy of `mark.svg` in [`marks/`](marks), are not: all rights reserved, with their permitted use in [TRADEMARKS.md](packages/library-ui/TRADEMARKS.md). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md).
