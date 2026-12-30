.PHONY: help deps browsers lint typecheck knip format token-lint build test test-browser measure-browser packed check sampler release
.DEFAULT_GOAL := help

help: ## — list the targets
	@awk -F':.*## ' '/^[a-z-]+:.*## /{printf "%-12s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

deps: ## — install from the lockfile
	pnpm install --frozen-lockfile

browsers: ## — install the Playwright engines and, on Linux, their system libraries
	pnpm exec playwright install --with-deps chromium firefox webkit

lint: ## — eslint
	pnpm -s lint

typecheck: ## — tsc without emit
	pnpm -s typecheck

knip: ## — knip: unused files, exports and dependencies
	pnpm exec knip

format: ## — prettier check
	pnpm -s format:check

# --- token-lint: the canonical colour-and-pixel literal gate. Consumers copy this block verbatim and change only TOKEN_LINT_TOKEN_FILES and TOKEN_LINT_DEMO_FILES. ---
# A colour or pixel literal lives in a token file; everything else names a token.
# The patterns are POSIX ERE matched with `-i`, so they run the same under macOS and GNU git: `\b` is not portable, and a boundary class stands for it.
# TOKEN_LINT_PATTERN: 6/8-digit hex (not after a word character or `&`, so a URL fragment, an issue reference or an HTML entity passes; not before `-`), colour functions (not method calls such as `tip.lab(`), and a Tailwind utility's arbitrary value: `-[#…]`, `-[rgb(…`, `-[hsl(…`, `-[Npx]`.
# TOKEN_LINT_PATTERN_CSS: 3/4-digit hex, in CSS only (elsewhere `#abc` is an anchor or an id).
TOKEN_LINT_FILES = '*.css' '*.ts' '*.tsx' '*.astro' '*.mdx' '*.html'
TOKEN_LINT_PATTERN = (^|[^&0-9A-Za-z_])\#[0-9a-f]{6}([0-9a-f]{2})?([^0-9A-Za-z_-]|$$)|(^|[^.0-9A-Za-z_])(rgba?|hsla?|oklch|oklab|lab|lch)\(|-\[(\#[0-9a-f]|(rgb|hsl)a?\(|-?[0-9.]+px\])
TOKEN_LINT_PATTERN_CSS = (^|[^&0-9A-Za-z_])\#[0-9a-f]{3,4}([^0-9A-Za-z_-]|$$)
TOKEN_LINT_TOKEN_FILES = packages/library-ui/src/css/tokens.css
TOKEN_LINT_DEMO_FILES = \
	sampler/src/ux-overhaul/findings.ts \
	sampler/src/ux-deep/changes/visual-system.ts \
	sampler/src/pdf/papers.ts \
	sampler/src/pages/contributor-card.astro \
	sampler/src/pages/person-mark.astro
# Exempt in every repository, at any depth: test and browser directories, `*.test.*`, `*.spec.*`, `*.pw.*`, `public/`, golden files, generated files; and, per repository, the named demonstration files above, which show a colour as their subject or carry an inline sample image.
TOKEN_LINT_EXEMPT_SHARED = '**/test/**' '**/browser/**' '**/*.test.*' '**/*.spec.*' '**/*.pw.*' '**/public/**' '**/*.golden.json' '**/*.gen.*' '**/generated/**'
TOKEN_LINT_EXCLUDE = $(foreach f,$(TOKEN_LINT_TOKEN_FILES) $(TOKEN_LINT_DEMO_FILES) $(TOKEN_LINT_EXEMPT_SHARED),':(exclude,glob)$(patsubst '%',%,$(f))')

token-lint: ## — refuse a colour or pixel literal outside the token files
	@found=0; \
	scan() { eval "git grep -n -i -E \"\$$1\" -- $$2 $(TOKEN_LINT_EXCLUDE)"; rc=$$?; \
	  if [ $$rc -gt 1 ]; then echo 'token-lint: git grep failed' >&2; exit 2; fi; if [ $$rc = 0 ]; then found=1; fi; }; \
	scan '$(TOKEN_LINT_PATTERN)' "$(TOKEN_LINT_FILES)"; \
	scan '$(TOKEN_LINT_PATTERN_CSS)' "'*.css'"; \
	if [ $$found = 1 ]; then echo 'token-lint: colour or pixel literals above belong in a token file ($(TOKEN_LINT_TOKEN_FILES))' >&2; exit 1; fi
# --- end token-lint ---

build: ## — compile to an empty dist
	rm -rf packages/library-ui/dist
	pnpm -s build

test: build ## — the Node tests, against the built package
	pnpm test

test-browser: build ## — the browser specs, in Chromium, Firefox and WebKit
	pnpm -s test:browser

measure-browser: ## — the chromium specs' durations and covered source lines against the baseline, in test-results/browser-measure.json
	node scripts/browser-measure.mjs

packed: build ## — build and type-check each consumer against the packed packages
	pnpm -s packed

check: lint typecheck knip format token-lint test test-browser packed ## — everything CI runs

sampler: build ## — the sampler site, on a local port
	@pnpm -s sampler

release: ## — tag the next semver and push it: make release TYPE=patch|minor|major
	@./scripts/release.sh "$(TYPE)"
