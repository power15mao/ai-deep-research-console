import { readdir, readFile, stat } from "node:fs/promises";
import { basename, isAbsolute, join, resolve } from "node:path";
import {
  initProject,
  readAudits,
  readBatches,
  readItems,
  readRelations,
  writeAudits,
  writeBatches,
  writeItems,
  writeRelations
} from "../core/project";
import type { ConversationBatch, ProjectConfig } from "../core/types";
import { createAuditBatch } from "./audit";
import { parseClaudeCodeTranscript, parseCodexTranscript, type NormalizedMessage } from "./adapters";
import { extractConversationBatch } from "./extractor";

export type ConversationSummary = {
  id: string;
  source: "codex" | "claude-code";
  title: string;
  startedAt: string;
  updatedAt: string;
  messageCount: number;
  path: string;
  status: "ready" | "empty";
};

export type ConversationPreview = {
  conversation: ConversationSummary;
  messages: NormalizedMessage[];
};

export type ConversationImportResult = {
  batch: ConversationBatch;
  audit: ReturnType<typeof createAuditBatch>;
  itemCount: number;
  relationCount: number;
};

const supportedExtensions = new Set([".jsonl", ".json", ".txt", ".md", ".log"]);

export async function listConversations(projectRoot: string): Promise<ConversationSummary[]> {
  const store = await initProject(projectRoot);
  const summaries = await Promise.all(
    store.config.logSources
      .filter((source) => source.enabled && !source.path.startsWith("auto://"))
      .map((source) => listSource(projectRoot, source))
  );

  return summaries
    .flat()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function previewConversation(
  projectRoot: string,
  id: string
): Promise<ConversationPreview> {
  const conversation = await findConversation(projectRoot, id);
  const transcriptText = await readFile(conversation.path, "utf8");
  const messages = parseBySource(conversation.source, transcriptText).slice(0, 8);

  return { conversation, messages };
}

export async function importConversation(
  projectRoot: string,
  id: string
): Promise<ConversationImportResult> {
  const store = await initProject(projectRoot);
  const conversation = await findConversation(projectRoot, id);
  const transcriptText = await readFile(conversation.path, "utf8");
  const result = extractConversationBatch({
    projectId: store.config.projectId,
    source: conversation.source,
    transcriptText,
    config: store.config
  });
  const audit = createAuditBatch(result);

  await writeItems(projectRoot, [...(await readItems(projectRoot)), ...result.items]);
  await writeRelations(projectRoot, [...(await readRelations(projectRoot)), ...result.relations]);
  await writeBatches(projectRoot, [...(await readBatches(projectRoot)), result.batch]);
  await writeAudits(projectRoot, [...(await readAudits(projectRoot)), audit]);

  return {
    batch: result.batch,
    audit,
    itemCount: result.items.length,
    relationCount: result.relations.length
  };
}

async function findConversation(projectRoot: string, id: string): Promise<ConversationSummary> {
  const conversations = await listConversations(projectRoot);
  const conversation = conversations.find((candidate) => candidate.id === id);

  if (!conversation) {
    throw new Error(`Conversation not found: ${id}`);
  }

  return conversation;
}

async function listSource(
  projectRoot: string,
  source: ProjectConfig["logSources"][number]
): Promise<ConversationSummary[]> {
  const root = isAbsolute(source.path) ? source.path : resolve(projectRoot, source.path);
  const files = await listTranscriptFiles(root);

  return Promise.all(files.map((file) => summarizeFile(file, source.type)));
}

async function listTranscriptFiles(path: string): Promise<string[]> {
  const stats = await stat(path);

  if (stats.isFile()) {
    return isSupported(path) ? [path] : [];
  }

  const entries = await readdir(path, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter(isSupported);
}

async function summarizeFile(
  path: string,
  source: ConversationSummary["source"]
): Promise<ConversationSummary> {
  const [raw, stats] = await Promise.all([readFile(path, "utf8"), stat(path)]);
  const messages = parseBySource(source, raw);
  const firstUserMessage = messages.find((message) => message.role === "user") ?? messages[0];
  const title = firstUserMessage ? makeTitle(firstUserMessage.text) : basename(path);

  return {
    id: makeId(`${source}:${path}`),
    source,
    title,
    startedAt: stats.birthtime.toISOString(),
    updatedAt: stats.mtime.toISOString(),
    messageCount: messages.length,
    path,
    status: messages.length > 0 ? "ready" : "empty"
  };
}

function parseBySource(source: ConversationSummary["source"], text: string): NormalizedMessage[] {
  return source === "claude-code" ? parseClaudeCodeTranscript(text) : parseCodexTranscript(text);
}

function makeTitle(text: string): string {
  const title = text.replace(/^(question|q)\s*[:：]\s*/i, "").replace(/\s+/g, " ").trim();
  return title.length > 72 ? `${title.slice(0, 69)}...` : title;
}

function isSupported(path: string): boolean {
  const lower = path.toLowerCase();
  return [...supportedExtensions].some((extension) => lower.endsWith(extension));
}

function makeId(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return `conv_${hash.toString(16)}`;
}
