# AI Deep Research Console V1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local Node/TypeScript browser app and CLI for an AI deep research console that turns Codex/Claude Code project discussions into draft research items, relations, audits, and direction-control visuals.

**Architecture:** TypeScript project with shared core types, filesystem storage, CLI commands, local HTTP API, and browser UI. Project truth lives in `.decision-map`; global registry/index data lives outside project scope. V1 uses deterministic mock extraction for tests and exposes model-provider seams for future OpenAI/local embedding integration.

**Tech Stack:** Node 22, TypeScript, Vite, React, Vitest, Zod, Commander, Express.

---

### Task 1: Scaffold and Core Types

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`
- Create: `src/core/types.ts`, `src/core/schema.ts`
- Test: `tests/core-schema.test.ts`

**Model / Reasoning:** `gpt-5.4 high` for schema/interface decisions; `gpt-5.4 medium` for mechanical project config edits. Reserve `gpt-5.5 high` for final review or repeated failure diagnosis only.

- [ ] Add TypeScript/Vite/Vitest project configuration.
- [ ] Define `ResearchItem`, `Relation`, `ConversationBatch`, `AuditBatch`, `ProjectConfig`.
- [ ] Add Zod schemas and schema validation tests.

### Task 2: Storage and Project Config

**Files:**
- Create: `src/core/paths.ts`, `src/core/storage.ts`, `src/core/project.ts`
- Test: `tests/project-storage.test.ts`

**Model / Reasoning:** `gpt-5.4 high` for storage boundary decisions; `gpt-5.4 medium` for filesystem helper implementation.

- [ ] Implement project-local `.decision-map` directory creation.
- [ ] Implement default project config.
- [ ] Implement JSONL read/write helpers for items, relations, batches, and audits.
- [ ] Add tests for init and round-trip storage.

### Task 3: Ingest and Audit Pipeline

**Files:**
- Create: `src/pipeline/adapters.ts`, `src/pipeline/extractor.ts`, `src/pipeline/audit.ts`
- Test: `tests/pipeline.test.ts`

**Model / Reasoning:** `gpt-5.4 high` for log adapter, extraction contract, audit logic, and first-pass failure diagnosis; escalate to `gpt-5.5 high` only after repeated failures or high-impact architecture uncertainty. Runtime extractor defaults use cheap OpenAI `low/medium` by batch risk.

- [ ] Implement Codex/Claude fixture adapters.
- [ ] Implement deterministic V1 extractor from transcript text into draft items/relations.
- [ ] Implement medium auto-confirm defaults.
- [ ] Implement audit checks for missing evidence, untested assumptions, critical relations, and conflicts.

### Task 4: CLI and HTTP API

**Files:**
- Create: `src/cli.ts`, `src/server.ts`, `src/api/routes.ts`
- Test: `tests/cli-api.test.ts`

**Model / Reasoning:** `gpt-5.4 medium` for CLI/API implementation; `gpt-5.4 high` if route boundaries or state contracts need redesign.

- [ ] Implement `decision init`, `ingest`, `status`, `review`, `doctor`.
- [ ] Implement local API endpoints for project status, graph, audit batches, evidence preview, and exports.
- [ ] Add tests for CLI commands and API route behavior.

### Task 5: Browser UI

**Files:**
- Create: `src/ui/App.tsx`, `src/ui/styles.css`, `src/main.tsx`
- Test: `tests/ui-smoke.test.ts`

**Model / Reasoning:** `gpt-5.4 medium` for component implementation; `gpt-5.4 high` for UI information architecture review and readability tradeoffs; reserve `gpt-5.5 high` for final review only.

- [ ] Implement first-screen layout: domain cluster map, question chain, audit panel, evidence preview.
- [ ] Keep visible graph under 60 nodes.
- [ ] Add smoke test that renders key UI labels.

### Task 6: Export and Verification

**Files:**
- Create: `src/core/export.ts`
- Test: `tests/export.test.ts`

**Model / Reasoning:** `gpt-5.4 medium` for export implementation and smoke verification; `gpt-5.5 high` only for final review, major repeated debugging, and answer quality gate.

- [ ] Implement JSON, Markdown, and CSV export.
- [ ] Run full test suite.
- [ ] Run CLI doctor on a fixture project.
- [ ] Run UI build.
- [ ] Record verification in `progress.md`.
