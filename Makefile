.PHONY: help deps browsers lint typecheck knip format build test test-browser packed check sampler release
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

build: ## — compile to an empty dist
	rm -rf packages/library-ui/dist
	pnpm -s build

test: build ## — the Node tests, against the built package
	pnpm test

test-browser: build ## — the browser specs, in Chromium, Firefox and WebKit
	pnpm -s test:browser

packed: build ## — build and type-check each consumer against the packed packages
	pnpm -s packed

check: lint typecheck knip format test test-browser packed ## — everything CI runs

sampler: build ## — the sampler site, on a local port
	@pnpm -s sampler

release: ## — tag the next semver and push it: make release TYPE=patch|minor|major
	@./scripts/release.sh "$(TYPE)"
