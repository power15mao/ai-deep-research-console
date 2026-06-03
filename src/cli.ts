import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  initProject,
  loadProject,
  readAudits,
  readBatches,
  readItems,
  readRelations,
  writeAudits,
  writeBatches,
  writeItems,
  writeRelations
} from "./core/project";
import { resolveProjectConfigPath } from "./core/paths";
import type { ConversationBatch } from "./core/types";
import { createAuditBatch } from "./pipeline/audit";
import { extractConversationBatch } from "./pipeline/extractor";

type CliIo = {
  stdout?: (line: string) => void;
  stderr?: (line: string) => void;
};

type ParsedArgs = {
  command: string;
  options: Record<string, string | boolean>;
};

export async function runCli(argv = process.argv.slice(2), io: CliIo = {}): Promise<void> {
  const parsed = parseArgs(argv);
  const out = io.stdout ?? ((line: string) => console.log(line));
  const err = io.stderr ?? ((line: string) => console.error(line));
  const projectRoot = resolve(String(parsed.options.project ?? "."));

  try {
    switch (parsed.command) {
      case "init":
        await initProject(projectRoot);
        out(`initialized: ${projectRoot}`);
        return;
      case "ingest":
        await ingest(projectRoot, parsed.options, out);
        return;
      case "status":
        out(await formatStatus(projectRoot));
        return;
      case "review":
        out(await formatReview(projectRoot));
        return;
      case "doctor":
        out(await formatDoctor(projectRoot));
        return;
      default:
        throw new Error(`Unknown command: ${parsed.command || "(empty)"}`);
    }
  } catch (error) {
    err(`error: ${(error as Error).message}`);
    throw error;
  }
}

async function ingest(
  projectRoot: string,
  options: Record<string, string | boolean>,
  out: (line: string) => void
): Promise<void> {
  const source = String(options.source ?? "codex") as ConversationBatch["source"];
  const file = options.file ? resolve(String(options.file)) : undefined;

  if (!["codex", "claude-code", "fixture"].includes(source)) {
    throw new Error(`Unsupported source: ${source}`);
  }
  if (!file) {
    throw new Error("Missing --file for ingest");
  }

  const store = await initProject(projectRoot);
  const transcriptText = await readFile(file, "utf8");
  const result = extractConversationBatch({
    projectId: store.config.projectId,
    source,
    transcriptText,
    config: store.config
  });
  const audit = createAuditBatch(result);

  await writeItems(projectRoot, [...(await readItems(projectRoot)), ...result.items]);
  await writeRelations(projectRoot, [...(await readRelations(projectRoot)), ...result.relations]);
  await writeBatches(projectRoot, [...(await readBatches(projectRoot)), result.batch]);
  await writeAudits(projectRoot, [...(await readAudits(projectRoot)), audit]);

  out(`ingested: ${result.items.length} items, ${result.relations.length} relations, ${audit.issues.length} issues`);
}

export async function getProjectStatus(projectRoot: string): Promise<{
  projectId: string;
  name: string;
  itemCount: number;
  relationCount: number;
  batchCount: number;
  auditCount: number;
  visibleNodeLimit: number;
  model: Awaited<ReturnType<typeof loadProject>>["config"]["model"];
}> {
  const store = await loadProject(projectRoot);
  const [items, relations, batches, audits] = await Promise.all([
    readItems(projectRoot),
    readRelations(projectRoot),
    readBatches(projectRoot),
    readAudits(projectRoot)
  ]);

  return {
    projectId: store.config.projectId,
    name: store.config.name,
    itemCount: items.length,
    relationCount: relations.length,
    batchCount: batches.length,
    auditCount: audits.length,
    visibleNodeLimit: 60,
    model: store.config.model
  };
}

async function formatStatus(projectRoot: string): Promise<string> {
  const status = await getProjectStatus(projectRoot);
  return [
    `project: ${status.name}`,
    `items: ${status.itemCount}`,
    `relations: ${status.relationCount}`,
    `batches: ${status.batchCount}`,
    `audits: ${status.auditCount}`,
    `visibleNodeLimit: ${status.visibleNodeLimit}`
  ].join("\n");
}

async function formatReview(projectRoot: string): Promise<string> {
  const audits = await readAudits(projectRoot);
  const latest = audits.at(-1);

  if (!latest) {
    return "review: no audit batches";
  }

  return [
    `review: ${latest.id}`,
    `newItems: ${latest.newItemIds.length}`,
    `newRelations: ${latest.newRelationIds.length}`,
    `issues: ${latest.issues.length}`,
    ...latest.issues.map((issue) => `- [${issue.severity}] ${issue.type}: ${issue.title}`)
  ].join("\n");
}

async function formatDoctor(projectRoot: string): Promise<string> {
  let configExists = true;
  try {
    await access(resolveProjectConfigPath(projectRoot));
  } catch {
    configExists = false;
  }

  if (!configExists) {
    return [
      "doctor: needs attention",
      "- config: missing",
      "- logSources: unknown",
      "- extractorModel: unknown",
      "- embedding: unknown",
      "- exports: unknown"
    ].join("\n");
  }

  const store = await loadProject(projectRoot);
  const enabledSources = store.config.logSources.filter((source) => source.enabled);
  const checks = [
    ["config", Boolean(store.config.projectId)],
    ["logSources", enabledSources.length > 0],
    ["extractorModel", store.config.model.extractor.length > 0],
    ["embedding", store.config.model.embedding.length > 0],
    ["exports", Object.values(store.config.exports).some(Boolean)]
  ] as const;

  const ok = checks.every(([, passed]) => passed);
  return [
    `doctor: ${ok ? "ok" : "needs attention"}`,
    ...checks.map(([name, passed]) => `- ${name}: ${passed ? "ok" : "fail"}`)
  ].join("\n");
}

function parseArgs(argv: string[]): ParsedArgs {
  const [command = "", ...rest] = argv;
  const options: Record<string, string | boolean> = {};

  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (!token.startsWith("--")) {
      continue;
    }

    const key = token.slice(2);
    const next = rest[index + 1];
    if (next && !next.startsWith("--")) {
      options[key] = next;
      index += 1;
    } else {
      options[key] = true;
    }
  }

  return { command, options };
}

if (process.argv[1]?.endsWith("cli.ts") || process.argv[1]?.endsWith("cli.js")) {
  runCli().catch(() => {
    process.exitCode = 1;
  });
}
