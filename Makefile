.DEFAULT_GOAL := help
export EC_VERSION := v4.0.2
.PHONY: help install dev dev-github dev-app lint typecheck arch test build e2e check ci fix

help:
	$(info make install    Install packages and Playwright browsers)
	$(info make dev        Run the app locally against the fake GitHub, no real token needed)
	$(info make lint       EditorConfig, Prettier, ESLint, markdownlint)
	$(info make typecheck  TypeScript)
	$(info make arch       Architecture import rules)
	$(info make test       Unit, integration and component tests with coverage)
	$(info make build      Production build)
	$(info make e2e        End-to-end tests on iPhone WebKit and Desktop Chromium)
	$(info make check      lint, typecheck, arch, test, build: run before every push)
	$(info make ci         check and e2e: everything CI runs)
	$(info make fix        Fix formatting and lint problems)
	$(info make help       List all commands)
	@exit 0

install:
	npm ci
	npm run test:e2e:install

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

typecheck:
	npm run typecheck

arch:
	npm run arch

test:
	npm run test:coverage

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
