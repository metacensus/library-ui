.PHONY: help deps browsers lint typecheck knip format build test test-browser packed check sampler release
.DEFAULT_GOAL := help

help: ## — list the targets
	@awk -F':.*## ' '/^[a-z-]+:.*## /{printf "%-12s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

deps: ## — install from the lockfile
	npm ci

browsers: ## — install the Playwright engines and, on Linux, their system libraries
	npx playwright install --with-deps chromium firefox webkit

lint: ## — eslint
	npm run -s lint

typecheck: ## — tsc without emit
	npm run -s typecheck

knip: ## — knip: unused files, exports and dependencies
	npx knip

format: ## — prettier check
	npm run -s format:check

build: ## — compile to an empty dist
	rm -rf packages/library-ui/dist
	npm run -s build

test: build ## — the Node tests, against the built package
	npm test

test-browser: build ## — the browser specs, in Chromium, Firefox and WebKit
	npm run -s test:browser

packed: build ## — build and type-check each consumer against the packed packages
	npm run -s packed

check: lint typecheck knip format test test-browser packed ## — everything CI runs

sampler: build ## — the sampler site, on a local port
	@npm run -s sampler

release: ## — tag the next semver and push it: make release TYPE=patch|minor|major
	@./scripts/release.sh "$(TYPE)"
