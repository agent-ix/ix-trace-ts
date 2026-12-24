# =============================================================================
# ix-trace-ts Makefile
# =============================================================================
# This Makefile provides backwards compatibility by delegating to pnpm scripts.
# All primary functionality is defined in package.json scripts section.
# Run 'pnpm run' to see all available scripts with descriptions.
# =============================================================================

# =============================================================================
# Core Development
# =============================================================================

.PHONY: build
build:
	pnpm run build

.PHONY: test
test:
	pnpm run test

# The CI job's two steps: test, then record. The record step runs when the tests
# fail, and the target then still fails. TEST_RUN and TEST_TOOL are overridable.
TEST_RUN ?= pnpm exec vitest run
TEST_TOOL ?= vitest $(shell node -p "require('vitest/package.json').version")

.PHONY: test-evidence
test-evidence:
	@rm -f junit.xml; status=0; \
	QUIRE_TRACE_EMIT=1 $(TEST_RUN) || status=$$?; \
	quoin evidence record --suite SUITE-001 --tool "$(TEST_TOOL)" \
		--adapter junit --results junit.xml || exit 1; \
	exit $$status

.PHONY: test-json
test-json:
	pnpm run test:json

.PHONY: lint
lint:
	pnpm run lint

.PHONY: format
format:
	pnpm run format

.PHONY: format-check
format-check:
	pnpm run format:check

.PHONY: clean
clean:
	pnpm run clean

# =============================================================================
# Package Management
# =============================================================================

.PHONY: install
install:
	pnpm install

.PHONY: update-lock
update-lock:
	pnpm run update-lock

.PHONY: add-packages
add-packages:
	@echo "Adding packages: $(PACKAGES)"
	pnpm run pkg:add $(PACKAGES)

.PHONY: add-dev-packages
add-dev-packages:
	@echo "Adding dev packages: $(PACKAGES)"
	pnpm run pkg:add-dev $(PACKAGES)

.PHONY: update-packages
update-packages:
	pnpm run pkg:update

.PHONY: update-packages-latest
update-packages-latest:
	pnpm run pkg:update-latest

.PHONY: use-local
use-local:
	@echo "Switching $(p) to local..."
	pnpm run pkg:use-local $(p)

.PHONY: use-upstream
use-upstream:
	@echo "Switching $(p) to upstream..."
	pnpm run pkg:use-upstream $(p)

.PHONY: refresh-local
refresh-local:
	pnpm run pkg:refresh-local

# =============================================================================
# Versioning & Info
# =============================================================================

.PHONY: version
version:
	@pnpm run version

.PHONY: info
info:
	@pnpm run info

# =============================================================================
# Docker & Publishing
# =============================================================================

.PHONY: docker-build
docker-build:
	pnpm run docker:build


.PHONY: tags
tags:
	@pnpm run tags

# =============================================================================
# Help
# =============================================================================

.PHONY: help
help:
	@echo "ix-trace-ts Makefile - Backwards compatibility wrapper"
	@echo ""
	@echo "This Makefile delegates to pnpm scripts defined in package.json"
	@echo "Run 'pnpm run' to see all available scripts"
	@echo ""
	@echo "Common targets:"
	@echo "  make build              - Build TypeScript"
	@echo "  make test               - Run tests"
	@echo "  make test-evidence      - Run tests and record their evidence"
	@echo "  make lint               - Run linter"
	@echo "  make format             - Format code"
	@echo "  make clean              - Remove build artifacts"
	@echo "  make install            - Install dependencies"
	@echo "  make version            - Show computed version"
	@echo "  make info               - Show git info"

# =============================================================================
# Documentation figures
# =============================================================================
# docs/images/figures.json defines the figures; `ixd build` (agent-ix/ix-diagrams) renders them.
# Install it with: cargo install --git https://github.com/agent-ix/ix-diagrams ix-diagrams

IXD ?= ixd

.PHONY: figures
figures:
	$(IXD) build docs/images/figures.json --out docs/images

.PHONY: figures-check
figures-check:
	$(IXD) build docs/images/figures.json --out docs/images --check
