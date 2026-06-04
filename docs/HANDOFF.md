# AI Deep Research Console V1 Handoff

## Project Address
- Workspace: `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console`
- Browser UI when dev server is running: `http://127.0.0.1:4173`
- Current app type: local Node/TypeScript service + React/Vite browser UI.

## Current Status
- Core V1 is implemented and verified:
  - Project config and `.decision-map` local storage.
  - `ResearchItem`, `Relation`, `ConversationBatch`, `AuditBatch` schemas.
  - Codex / Claude Code transcript parsing.
  - Deterministic extraction into items, relations, batches, and audits.
  - CLI: `init`, `ingest`, `status`, `review`, `doctor`.
  - HTTP API: status, graph, audits, evidence preview, exports.
  - API connection panel in UI.
  - Conversation import API and UI.
  - Metaso/Apple-inspired node visuals.
- UI V2 graph workbench layout is implemented and committed:
  - Commit `86372cd` matches the user-provided three-panel graph workbench target.
  - First screen uses a top status header, left research-layer panel, central map canvas, and right inspector panel.
  - Central map uses a `1580 x 980` draggable SVG/React graph world with draggable nodes.
  - Sample nodes now describe the career-route / provable-portfolio decision chain shown in the target screenshot.
  - Relation lines are dotted, labeled, color-layered, and routed from visible node ports.
  - Bottom floating controls include `适配视图`, `重置画布`, `Provider Vault`, and `审计队列`.
- Latest recorded verification:
  - `2026-06-04 npm test`: 6 files passed, 19 tests passed.
  - `2026-06-04 npm run build`: passed.
  - `2026-06-04 Playwright screenshots`: desktop `2048x1024` and mobile `390x900` captured under ignored `output/playwright/`.
- Workspace is now a git repository from this directory.
- Current working tree should be clean after commit `86372cd`.

## Key Code Addresses
- UI app: `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console\src\ui\App.tsx`
- UI styles: `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console\src\ui\styles.css`
- API routes: `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console\src\api\routes.ts`
- CLI: `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console\src\cli.ts`
- Server: `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console\src\server.ts`
- Conversation indexing/import: `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console\src\pipeline\conversations.ts`
- Transcript adapters: `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console\src\pipeline\adapters.ts`
- Extractor: `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console\src\pipeline\extractor.ts`
- Audit: `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console\src\pipeline\audit.ts`
- Core storage/config: `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console\src\core\project.ts`
- Core schemas/types: `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console\src\core\schema.ts`, `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console\src\core\types.ts`
- Tests: `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console\tests`
- Persistent plan: `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console\task_plan.md`
- Progress log: `C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console\progress.md`

## Implemented API Surface
- `GET /api/status`
- `GET /api/graph`
- `GET /api/audits`
- `GET /api/evidence?refId=...`
- `GET /api/exports/json`
- `GET /api/exports/markdown`
- `GET /api/exports/csv`
- `GET /api/conversations`
- `GET /api/conversations/:id/preview`
- `POST /api/conversations/:id/import`

## Conversation Import Behavior
- Source: configured enabled log sources in project config.
- Current scanner ignores `auto://...` placeholder sources.
- It supports transcript files ending in `.jsonl`, `.json`, `.txt`, `.md`, `.log`.
- Conversation list contains:
  - `id`
  - `source`
  - `title`
  - `startedAt`
  - `updatedAt`
  - `messageCount`
  - `path`
  - `status`
- Title fallback: first user message, truncated.
- Time fallback: filesystem birthtime / mtime.
- Import is confirm-before-write: preview first, then `POST /import`.

## UI Direction Locked In
- Main visual reference: Metaso / 秘塔深度研究 node graph screenshots provided by user.
- Secondary references:
  - Apple UI: soft surfaces, calm colors, rounded cards, light shadows, clear hierarchy.
  - Raycast: fast switcher / command-panel feel for API and conversation import panels.
  - Linear: restrained density and status clarity.
  - Langfuse-like structure for AI session/trace thinking.
- Kumu is not a visual reference. It is only a weak functional reference for complex relation management.
- Local `AGENTS.md` instruction for this vault: `凡事优先github`. Before inventing major graph/layout behavior, check mature GitHub references first.

## Node UI Requirements
- Nodes should look like the user screenshots:
  - Soft tinted background.
  - Thin colored border.
  - Rounded corners.
  - Small colored status square.
  - Status title like `结论明确`, `结论待完善`, `信息缺失`.
  - Body text limited to short summary.
  - Small source/document icon in top-right.
  - Multiple visible connection dots on the same node.
- Relation lines:
  - Default show all relations.
  - Use layered visibility: key lines stronger, ordinary lines lighter.
  - Dotted curved lines.
  - Text labels directly on lines, such as `需求`, `影响`, `替代`, `包含`, `数据来源`.
  - Multiple ports per card are allowed and desired.
- Do not over-focus on animation yet. User explicitly said to do UI first, animation later.

## Current UI Features
- `API 连接` button and panel:
  - Editable API base URL.
  - Fetches `/status`, `/graph`, `/audits`.
  - Shows connected/sample/error state.
- `会话导入` panel:
  - Lists conversations from `/api/conversations`.
  - Shows title/time/source/message count.
  - Selects and previews a conversation.
  - Imports after confirmation.
- Graph area:
  - Three-panel workbench: left research layers, central graph canvas, right selected-node inspector.
  - Metaso/Apple-inspired node card visual.
  - Dotted relation lines with labels.
  - Simplified visible left/right/bottom ports per node.
  - Drag to pan the graph world.
  - Drag nodes to rearrange the sample graph.
  - Floating reset/fit controls restore the default pan and node positions.
- Secondary panels:
  - Question chain.
  - Audit.
  - Drafts.
  - Evidence preview.
  - API connection.
  - Conversation import.

## Screenshot Context To Preserve
- The user-provided screenshot records the latest UI discussion around:
  - Target three-panel graph workbench with left layer list, center canvas, and right inspector.
  - Default graph focus, with the center canvas receiving the main screen share on desktop.
  - Avoiding the wrong interpretation of "0.75" as canvas zoom; the intended direction is overall layout proportion plus local relation-line compression.
  - Continuing toward a 33-column layout / hidden-state short-line strategy for cleaner dense relation routing.
  - Keeping the UI work static and readable first; animation comes later.
- Not yet implemented from that discussion:
  - A real favorite / 收藏 relation mode.
  - A formal 33-column layout algorithm.
  - Hidden-state-aware short-line routing.
  - Real `/api/graph` data binding for the canvas nodes.

## Commands
```powershell
cd "C:\Users\lbn79\Documents\Obsidian Vault\ai-deep-research-console"
npm test
npm run build
npm run cli -- init --project .
npm run cli -- status --project .
npm run cli -- doctor --project .
npm run dev -- --port 4173
```

## Known Caveats / Next Work
- Browser-level Playwright verification now works through temporary `npx playwright` commands; screenshots are ignored via `output/`.
- The graph is still sample-driven visually; full binding of graph nodes to real `/api/graph` data should be the next major step.
- Conversation source paths need real project config paths. Default `auto://...` placeholders are skipped by the scanner.
- The current node layout is static and manually positioned. Later work should add:
  - Layout from real graph data.
  - 33-column or equivalent deterministic layout for dense relation maps.
  - Node selection detail panel.
  - Hover relation highlighting.
  - Hidden-state-aware relation shortening.
  - Optional favorite / 收藏 line mode if the user still wants it.
  - Optional animation after static UI is approved.
- Need a better settings flow for configuring real Codex / Claude Code log folders.
- If opening a new Codex thread, start by reading this file, then `task_plan.md`, `progress.md`, `src/ui/App.tsx`, `src/pipeline/conversations.ts`, and `src/api/routes.ts`.

## User Preferences To Preserve
- Use `$superpowers` workflow for major engineering work.
- Prefer `gpt-5.4` for most implementation because it is cheaper; reserve `gpt-5.5 high` for final review or repeated hard failures.
- Keep agent count controlled, not huge fan-out.
- UI should be beautiful and usable, not merely functional.
- Metaso / 秘塔 deep research node graph is the primary visual target.
- Apple-like UI polish is welcome.
- Default relation display should show all relations, but with visual layering so it remains readable.
