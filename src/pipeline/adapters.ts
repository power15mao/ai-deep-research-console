import type { ConversationBatch } from "../core/types";

export type NormalizedMessageRole = "user" | "assistant" | "system" | "tool" | "unknown";

export type NormalizedMessage = {
  id: string;
  source: ConversationBatch["source"];
  role: NormalizedMessageRole;
  text: string;
};

export function parseCodexTranscript(text: string): NormalizedMessage[] {
  return parseTranscript(text, "codex");
}

export function parseClaudeCodeTranscript(text: string): NormalizedMessage[] {
  return parseTranscript(text, "claude-code");
}

function parseTranscript(text: string, source: ConversationBatch["source"]): NormalizedMessage[] {
  const messages = text
    .split(/\r?\n/)
    .flatMap((line) => parseJsonLine(line, source) ?? parseSpeakerLine(line, source))
    .filter((message): message is Omit<NormalizedMessage, "id"> => message.text.length > 0);

  return messages.map((message, index) => ({
    id: `${source.replace(/[^a-z0-9]+/g, "_")}_msg_${index + 1}`,
    ...message
  }));
}

function parseJsonLine(
  line: string,
  source: ConversationBatch["source"]
): Omit<NormalizedMessage, "id">[] | undefined {
  const trimmed = line.trim();

  if (!trimmed.startsWith("{")) {
    return undefined;
  }

  try {
    const parsed = JSON.parse(trimmed) as JsonRecord;
    const candidates = [
      parsed.item,
      parsed.message,
      parsed.response,
      parsed
    ].filter((candidate): candidate is JsonRecord => isRecord(candidate));

    for (const candidate of candidates) {
      const text = extractText(candidate.content ?? candidate.text ?? candidate.message);

      if (text.length > 0) {
        return [
          {
            source,
            role: normalizeRole(candidate.role ?? parsed.role ?? parsed.type),
            text
          }
        ];
      }
    }
  } catch {
    return undefined;
  }

  return undefined;
}

function parseSpeakerLine(
  line: string,
  source: ConversationBatch["source"]
): Omit<NormalizedMessage, "id">[] {
  const trimmed = line.trim();

  if (trimmed.length === 0) {
    return [];
  }

  const match = trimmed.match(/^(?:\[(?<bracket>[^\]]+)\]|(?<plain>[^:：]{1,24}))\s*[:：]\s*(?<text>.+)$/u);
  const speaker = match?.groups?.bracket ?? match?.groups?.plain;
  const text = match?.groups?.text ?? trimmed;

  return [
    {
      source,
      role: normalizeRole(speaker),
      text: text.trim()
    }
  ];
}

function normalizeRole(value: unknown): NormalizedMessageRole {
  const role = String(value ?? "").toLowerCase();

  if (["user", "human"].includes(role)) {
    return "user";
  }
  if (["assistant", "codex", "claude"].includes(role)) {
    return "assistant";
  }
  if (role === "system") {
    return "system";
  }
  if (["tool", "function"].includes(role)) {
    return "tool";
  }

  return "unknown";
}

function extractText(value: unknown): string {
  if (typeof value === "string") {
    return value.trim();
  }

  if (Array.isArray(value)) {
    return value
      .map((entry) => extractText(entry))
      .filter(Boolean)
      .join("\n")
      .trim();
  }

  if (isRecord(value)) {
    return extractText(value.text ?? value.content ?? value.message);
  }

  return "";
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type JsonRecord = Record<string, unknown>;
