.DEFAULT_GOAL := help
SHELL := /bin/bash

BACKEND := backend
FRONTEND := frontend
UV := uv

# Vite needs Node ^20.19 or >=22.12. If nvm is installed, switch to the version
# in frontend/.nvmrc rather than making the caller remember.
NVM := export NVM_DIR="$$HOME/.nvm"; [ -s "$$NVM_DIR/nvm.sh" ] && . "$$NVM_DIR/nvm.sh" && nvm use >/dev/null 2>&1;

.PHONY: help
help: ## Show available commands
	@grep -hE '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

# --- Setup ------------------------------------------------------------------
.PHONY: install
install: install-backend install-frontend ## Install backend and frontend dependencies

.PHONY: install-backend
install-backend: ## Create the backend venv and install dependencies (incl. dev group)
	cd $(BACKEND) && $(UV) sync
	@test -f $(BACKEND)/.env || (cp $(BACKEND)/.env.example $(BACKEND)/.env && echo "Created backend/.env from .env.example")

.PHONY: install-frontend
install-frontend: ## Install frontend dependencies
	cd $(FRONTEND) && $(NVM) npm install
	@test -f $(FRONTEND)/.env || (cp $(FRONTEND)/.env.example $(FRONTEND)/.env && echo "Created frontend/.env from .env.example")

# --- Database ---------------------------------------------------------------
.PHONY: db-up
db-up: ## Start the Postgres container
	docker compose up -d db
	@echo "Waiting for Postgres..."
	@until docker compose exec -T db pg_isready -U calorie -d calorie_tracker >/dev/null 2>&1; do sleep 1; done
	@echo "Postgres ready on localhost:55432"

.PHONY: db-down
db-down: ## Stop the Postgres container
	docker compose down

.PHONY: db-reset
db-reset: ## Destroy the database volume and rebuild it from scratch
	docker compose down -v
	$(MAKE) db-up seed

.PHONY: seed
seed: ## Create the tables and load demo users and sample food entries (REPLACES all entries)
	cd $(BACKEND) && .venv/bin/python -m app.seed

.PHONY: tokens
tokens: ## List every user and their current API token
	cd $(BACKEND) && .venv/bin/python -m app.set_token --list

.PHONY: set-token
set-token: ## Rotate one token, keeping all data: make set-token email=a@b.com [token=value]
	cd $(BACKEND) && .venv/bin/python -m app.set_token $(email) $(token)

# --- Run --------------------------------------------------------------------
.PHONY: backend
backend: ## Run the API on http://localhost:8000
	cd $(BACKEND) && .venv/bin/uvicorn app.main:app --reload --port 8000

.PHONY: frontend
frontend: ## Run the UI on http://localhost:5173
	cd $(FRONTEND) && $(NVM) npm run dev

.PHONY: dev
dev: ## Start the database, then print how to run both apps
	$(MAKE) db-up
	@echo ""
	@echo "Run these in two terminals:"
	@echo "  make backend    # API  -> http://localhost:8000/docs"
	@echo "  make frontend   # UI   -> http://localhost:5173"

# --- Tests ------------------------------------------------------------------
.PHONY: test
test: test-backend test-frontend ## Run all tests

.PHONY: test-backend
test-backend: ## Run backend tests (requires the Postgres container)
	cd $(BACKEND) && .venv/bin/pytest -q

.PHONY: test-frontend
test-frontend: ## Run frontend tests
	cd $(FRONTEND) && $(NVM) npm test

.PHONY: lint
lint: ## Lint both sides
	cd $(BACKEND) && .venv/bin/ruff check app tests
	cd $(FRONTEND) && $(NVM) npm run lint
