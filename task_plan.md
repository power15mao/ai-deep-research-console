# AI Deep Research Console V1 Task Plan

## Objective
Build a local browser-based AI deep research console that ingests project-scoped Codex/Claude Code discussion logs, creates draft research items and relations, supports review/audit, and renders a first-screen control surface for direction tracking.

## Execution System
- Use `planning-with-files` for persistent plan, findings, and progress.
- Use Superpowers workflow:
  - `writing-plans` for implementation planning.
  - `subagent-driven-development` where tasks have disjoint write scopes.
  - `test-driven-development` for schema, storage, CLI/API, and export logic.
  - `verification-before-completion` before claiming complete.
  - `requesting-code-review` and `answer-quality-gate` before final handoff.

## Phases

### Phase 1: Project Scaffold and Core Types
Status: complete
- Create Node/TypeScript project.
- Define `ResearchItem`, `Relation`, `ConversationBatch`, `AuditBatch`, `ProjectConfig`.
- Add schema validation tests.

### Phase 2: Storage and Project Config
Status: complete
- Implement project-local `.decision-map` storage.
- Implement global registry/cache path helpers.
- Implement `decision init` behavior.

### Phase 3: Ingest, Drafting, and Audit
Status: complete
- Implement log source adapters for Codex and Claude Code with fixture-based parsing.
- Implement incremental draft batch creation.
- Implement low-risk auto-confirm rules and critical relation review routing.

### Phase 4: CLI and HTTP API
Status: complete
- Implement CLI commands: `init`, `ingest`, `status`, `review`, `doctor`.
- Implement local HTTP API for projects, graph data, audit batches, evidence preview, exports.

### Phase 5: Browser UI
Status: complete with API connection panel and sample-data fallback
- Render domain cluster overview and current question chain.
- Render batch review/audit surface.
- Render evidence preview panel.
- Keep visible graph under 60 nodes by default.
- Provide a first-class API connection/settings panel for local API base URL, connection status, and API-backed counters.
- Provide a conversation import panel that lists configured Codex/Claude conversations by title/time/source, previews the selected conversation, and imports only after confirmation.
- Use a Metaso/Apple-like research-node visual language: soft node cards, dotted curved relations, relationship text on lines, multiple ports per node, and layered all-relation rendering.

### Phase 6: Export and Verification
Status: complete
- Export JSON, Markdown, and CSV.
- Run unit, integration, CLI, and browser verification.
- Run code review and final quality gate.

## Agent Budget
- Maximum parallel agents: 3-4.
- Total agent runs target: 6-8.
- Initial workers:
  - Core/Data.
  - Pipeline.
  - UI.

## Model and Reasoning Routing
- Default implementation model: `gpt-5.4 medium` to balance speed and cost.
- Architecture, schema, adapters, audit logic: `gpt-5.4 high` first.
- Routine coding, CLI/API glue, ordinary React components, exports: `gpt-5.4 medium`; use `gpt-5.4-mini medium` only for very mechanical isolated edits.
- Final review, major failure diagnosis after repeated failures, and architecture consistency checks: reserve `gpt-5.5 high`.
- Runtime product pipeline:
  - Incremental summaries and low-risk item extraction: cheap OpenAI model, `low`.
  - Batch item/relation/audit extraction: cheap OpenAI model, `medium`.
  - Critical edges, risks, hypotheses, decisions: higher-quality model, `high`.
  - Embedding: local first; OpenAI embedding fallback only for search, dedupe, clustering, and missing-link candidates.
- No-model code paths: orchestration, state machines, auto-confirm rules, exports, CLI, HTTP API, and schema validation.
- Cost rule: prefer `gpt-5.4` whenever it can handle the task; escalate to `gpt-5.5` only when the extra reasoning quality is likely to change the outcome.

## Out of Scope V1
- Desktop app.
- MCP.
- Mobile approval.
- Full kanban/task board.
- Table as first-class view.
- Fully automatic deep research execution.
- tldraw whiteboard.
- Graph database.
- Full historical backfill.
