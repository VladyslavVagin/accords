.DEFAULT_GOAL := help
export EC_VERSION := v4.0.2
.PHONY: help install dev dev-github dev-app lint typecheck arch test build e2e check ci fix

ifeq ($(OS),Windows_NT)
SYSTEM_PYTHON := python
SCRIPTS_PYTHON ?= scripts/.venv/Scripts/python
else
SYSTEM_PYTHON := python3
SCRIPTS_PYTHON ?= scripts/.venv/bin/python
endif

help:
	$(info make install    Install packages, Playwright browsers and Python dev tools)
	$(info make dev        Run the app locally against the fake GitHub, no real token needed)
	$(info make lint       EditorConfig, Prettier, ESLint, markdownlint, Ruff)
	$(info make typecheck  TypeScript and mypy)
	$(info make arch       Architecture import rules)
	$(info make test       Vitest, speed checks and pytest, with coverage)
	$(info make build      Production build)
	$(info make e2e        End-to-end tests on iPhone WebKit and Desktop Chromium)
	$(info make check      lint, typecheck, arch, test, build: run before every push)
	$(info make ci         check and e2e (CI also runs actionlint, gitleaks, npm audit))
	$(info make fix        Fix formatting and lint problems)
	$(info make help       List all commands)
	@exit 0

install:
	npm ci
	npm run test:e2e:install
	$(SYSTEM_PYTHON) -m venv scripts/.venv
	$(SCRIPTS_PYTHON) -m pip install -r scripts/requirements-dev.txt

dev:
	$(MAKE) -j2 dev-github dev-app

dev-github: export PORT := 3001
dev-github:
	npm run fake-github

dev-app: export GITHUB_API_URL := http://localhost:3001
dev-app: export GITHUB_TOKEN := dev-token
dev-app: export GITHUB_REPO := owner/songs
dev-app: export GITHUB_BRANCH := main
dev-app: export SONGS_FOLDER :=
dev-app: export APP_PASSWORD := dev-password
dev-app: export SESSION_SECRET := dev-session-secret-dev-session-secret
dev-app:
	npm run dev

lint:
	npm run lint:editorconfig
	npm run format:check
	npm run lint
	npm run lint:md
	$(SCRIPTS_PYTHON) -m ruff check scripts
	$(SCRIPTS_PYTHON) -m ruff format --check scripts

typecheck:
	npm run typecheck
	$(SCRIPTS_PYTHON) -m mypy --config-file scripts/pyproject.toml scripts

arch:
	npm run arch

test:
	npm run test:coverage
	npm run bench
	$(SCRIPTS_PYTHON) -m pytest scripts --cov=songs_prep --cov-report=term-missing --cov-fail-under=90

build:
	npm run build

e2e:
	npm run test:e2e

check: lint typecheck arch test build

ci: check e2e

fix:
	npm run lint -- --fix
	npm run lint:md -- --fix
	npm run format
	$(SCRIPTS_PYTHON) -m ruff check --fix scripts
	$(SCRIPTS_PYTHON) -m ruff format scripts
