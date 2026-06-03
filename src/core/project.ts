import {
  auditBatchSchema,
  conversationBatchSchema,
  projectConfigSchema,
  relationSchema,
  researchItemSchema
} from "./schema";
import type {
  AuditBatch,
  ConversationBatch,
  ProjectConfig,
  Relation,
  ResearchItem
} from "./types";
import {
  resolveGlobalRegistryPath,
  resolveProjectConfigPath,
  resolveProjectDataPath,
  resolveProjectDir
} from "./paths";
import { ensureDir, readJsonFile, readJsonlFile, writeJsonFile, writeJsonlFile } from "./storage";

export type ProjectStore = {
  root: string;
  config: ProjectConfig;
};

export function createDefaultProjectConfig(projectRoot: string): ProjectConfig {
  const slug = projectRoot
    .replace(/^[A-Za-z]:/, "")
    .split(/[\\/]+/)
    .filter(Boolean)
    .slice(-1)[0] ?? "decision-project";

  return {
    projectId: slug.toLowerCase().replace(/[^a-z0-9._-]+/g, "-"),
    name: slug,
    logSources: [
      { type: "codex", path: "auto://codex/sessions", enabled: true },
      { type: "claude-code", path: "auto://claude-code/sessions", enabled: true }
    ],
    model: {
      extractor: "gpt-5.4-mini",
      reviewer: "gpt-5.5",
      embedding: "local-first"
    },
    autoConfirm: {
      enabled: true,
      acceptedTypes: ["claim", "evidence", "test"],
      minimumConfidence: "medium"
    },
    exports: {
      json: true,
      markdown: true,
      csv: true
    }
  };
}

export async function initProject(projectRoot: string): Promise<ProjectStore> {
  const projectDir = resolveProjectDir(projectRoot);
  await ensureDir(projectDir);
  await ensureDir(resolveProjectDataPath(projectRoot, "evidence"));

  const configPath = resolveProjectConfigPath(projectRoot);
  const existing = await readJsonFile<ProjectConfig | null>(configPath, null);
  const config = projectConfigSchema.parse(existing ?? createDefaultProjectConfig(projectRoot));
  await writeJsonFile(configPath, config);
  await updateGlobalRegistry(projectRoot, config);

  return { root: projectRoot, config };
}

export async function loadProject(projectRoot: string): Promise<ProjectStore> {
  const config = projectConfigSchema.parse(
    await readJsonFile(resolveProjectConfigPath(projectRoot), createDefaultProjectConfig(projectRoot))
  );
  return { root: projectRoot, config };
}

export async function updateGlobalRegistry(
  projectRoot: string,
  config: ProjectConfig
): Promise<void> {
  const registryPath = resolveGlobalRegistryPath();
  const registry = await readRegistry(registryPath);
  const next = registry.filter((entry) => entry.projectId !== config.projectId);
  next.push({ projectId: config.projectId, name: config.name, root: projectRoot });
  await writeJsonFile(registryPath, next);
}

async function readRegistry(path: string): Promise<Array<{ projectId: string; name: string; root: string }>> {
  try {
    return await readJsonFile<Array<{ projectId: string; name: string; root: string }>>(path, []);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return [];
    }
    throw error;
  }
}

export async function readItems(projectRoot: string): Promise<ResearchItem[]> {
  return (await readJsonlFile<ResearchItem>(resolveProjectDataPath(projectRoot, "items.jsonl"))).map(
    (item) => researchItemSchema.parse(item)
  );
}

export async function writeItems(projectRoot: string, items: ResearchItem[]): Promise<void> {
  items.forEach((item) => researchItemSchema.parse(item));
  await writeJsonlFile(resolveProjectDataPath(projectRoot, "items.jsonl"), items);
}

export async function readRelations(projectRoot: string): Promise<Relation[]> {
  return (
    await readJsonlFile<Relation>(resolveProjectDataPath(projectRoot, "relations.jsonl"))
  ).map((relation) => relationSchema.parse(relation));
}

export async function writeRelations(projectRoot: string, relations: Relation[]): Promise<void> {
  relations.forEach((relation) => relationSchema.parse(relation));
  await writeJsonlFile(resolveProjectDataPath(projectRoot, "relations.jsonl"), relations);
}

export async function readBatches(projectRoot: string): Promise<ConversationBatch[]> {
  return (
    await readJsonlFile<ConversationBatch>(resolveProjectDataPath(projectRoot, "batches.jsonl"))
  ).map((batch) => conversationBatchSchema.parse(batch));
}

export async function writeBatches(
  projectRoot: string,
  batches: ConversationBatch[]
): Promise<void> {
  batches.forEach((batch) => conversationBatchSchema.parse(batch));
  await writeJsonlFile(resolveProjectDataPath(projectRoot, "batches.jsonl"), batches);
}

export async function readAudits(projectRoot: string): Promise<AuditBatch[]> {
  return (await readJsonlFile<AuditBatch>(resolveProjectDataPath(projectRoot, "audits.jsonl"))).map(
    (audit) => auditBatchSchema.parse(audit)
  );
}

export async function writeAudits(projectRoot: string, audits: AuditBatch[]): Promise<void> {
  audits.forEach((audit) => auditBatchSchema.parse(audit));
  await writeJsonlFile(resolveProjectDataPath(projectRoot, "audits.jsonl"), audits);
}
