.PHONY: help deps browsers lint typecheck knip format token-lint build test test-browser packed check sampler release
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

# --- token-lint: the canonical colour-literal gate. Consumers copy this block verbatim, changing only TOKEN_LINT_TOKEN_FILES and TOKEN_LINT_DEMO_FILES. ---
# A colour or pixel literal lives in a token file; everything else names a token.
# The patterns are POSIX ERE, so they run the same under macOS and GNU git: `\b` is not portable, `([^0-9A-Za-z_]|$$)` stands for it.
# TOKEN_LINT_PATTERN: 6/8-digit hex, colour functions, and Tailwind arbitrary values `[#…]`, `[rgb…]`, `[hsl…]`, `[Npx]`, in every file type below.
# TOKEN_LINT_PATTERN_CSS: 3/4-digit hex, in CSS only (elsewhere `#abc` is an anchor or an id).
TOKEN_LINT_FILES = '*.css' '*.ts' '*.tsx' '*.astro' '*.mdx' '*.html'
TOKEN_LINT_PATTERN = \#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?([^0-9A-Za-z_]|$$)|(^|[^0-9A-Za-z_])(rgba?|hsla?|oklch|oklab|lab|lch)\(|\[(\#|rgb|hsl|[0-9.]+px)
TOKEN_LINT_PATTERN_CSS = \#[0-9a-fA-F]{3,4}([^0-9A-Za-z_]|$$)
# This repository's token files: the one place a literal is written.
TOKEN_LINT_TOKEN_FILES = packages/library-ui/src/css/tokens.css
# Demonstration data: pages and fixtures that show a colour as their subject, or carry an inline sample image.
TOKEN_LINT_DEMO_FILES = \
	sampler/src/ux-overhaul/findings.ts \
	sampler/src/ux-deep/changes/visual-system.ts \
	sampler/src/pdf/papers.ts \
	sampler/src/pages/contributor-card.astro \
	sampler/src/pages/person-mark.astro \
	sampler/src/sampler.css \
	packages/library-ui/src/css/styles.css
# Exempt everywhere: tests, browser specs and their helpers, `public/`, golden files, generated files.
TOKEN_LINT_EXEMPT_SHARED = 'test/**' 'browser/**' '**/*.test.*' '**/*.spec.*' '**/public/**' '**/*.golden.json' '**/*.gen.*' '**/generated/**'
TOKEN_LINT_EXCLUDE = $(foreach f,$(TOKEN_LINT_TOKEN_FILES) $(TOKEN_LINT_DEMO_FILES) $(TOKEN_LINT_EXEMPT_SHARED),':(exclude,glob)$(patsubst '%',%,$(f))')

token-lint: ## — refuse a colour literal outside the token files
	@found=0; \
	git grep -n -E '$(TOKEN_LINT_PATTERN)' -- $(TOKEN_LINT_FILES) $(TOKEN_LINT_EXCLUDE) && found=1; \
	git grep -n -E '$(TOKEN_LINT_PATTERN_CSS)' -- '*.css' $(TOKEN_LINT_EXCLUDE) && found=1; \
	if [ $$found = 1 ]; then echo 'token-lint: literals above belong in a token file ($(TOKEN_LINT_TOKEN_FILES))' >&2; exit 1; fi
# --- end token-lint ---

build: ## — compile to an empty dist
	rm -rf packages/library-ui/dist
	pnpm -s build

test: build ## — the Node tests, against the built package
	pnpm test

test-browser: build ## — the browser specs, in Chromium, Firefox and WebKit
	pnpm -s test:browser

packed: build ## — build and type-check each consumer against the packed packages
	pnpm -s packed

check: lint typecheck knip format token-lint test test-browser packed ## — everything CI runs

sampler: build ## — the sampler site, on a local port
	@pnpm -s sampler

release: ## — tag the next semver and push it: make release TYPE=patch|minor|major
	@./scripts/release.sh "$(TYPE)"
