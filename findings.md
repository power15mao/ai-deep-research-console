# Findings

## 2026-06-03
- Workspace root is `C:\Users\lbn79\Documents\Obsidian Vault`.
- This workspace is not currently a git repository.
- Node `v22.19.0`, npm `10.9.3`, and git are available.
- Ollama executable exists at `C:\Users\lbn79\AppData\Local\Programs\Ollama\ollama.exe`, but no Ollama process was running during planning checks.
- Installed relevant skills include `planning-with-files`, `superpowers`, `decision-chain-lab`, `goal-driven-work-system`, `ui-ux-pro-max`, `answer-quality-gate`, `diagnose`, and `playwright`.
- Superpowers child skills include `writing-plans`, `subagent-driven-development`, `executing-plans`, `test-driven-development`, and `verification-before-completion`.

## Design Decisions
- V1 product is a local browser-based AI deep research console, not a complete personal AI workstation.
- `ResearchItem` is the canonical object; graph nodes, table rows, cards, and Markdown exports are views over it.
- Project data lives inside `.decision-map`; global state is only registry, indexes, and caches.
- CLI and local HTTP API are first-class AI invocation surfaces; MCP is out of scope for V1.
- Runtime model orchestration is code-rules first. Embedding is for semantic similarity, not orchestration.

