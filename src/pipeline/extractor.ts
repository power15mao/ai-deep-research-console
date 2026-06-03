import type {
  ConversationBatch,
  ProjectConfig,
  Relation,
  ResearchItem,
  ResearchItemType,
  SourceRef
} from "../core/types";
import { parseClaudeCodeTranscript, parseCodexTranscript, type NormalizedMessage } from "./adapters";

type ExtractInput = {
  projectId: string;
  source: ConversationBatch["source"];
  transcriptText: string;
  config?: Pick<ProjectConfig, "autoConfirm">;
};

type ExtractResult = {
  items: ResearchItem[];
  relations: Relation[];
  batch: ConversationBatch;
};

const markerToType: Record<string, ResearchItemType> = {
  question: "question",
  q: "question",
  hypothesis: "hypothesis",
  claim: "claim",
  evidence: "evidence",
  counterpoint: "counterpoint",
  risk: "risk",
  test: "test",
  decision: "decision"
};

const confidenceRank = {
  low: 0,
  medium: 1,
  high: 2
} as const;

export function extractConversationBatch(input: ExtractInput): ExtractResult {
  const now = new Date().toISOString();
  const batchId = `${makeId("batch", `${input.projectId}-${input.source}-${input.transcriptText}`)}_${makeRunSuffix()}`;
  const messages = parseMessages(input.source, input.transcriptText);
  const items = extractItems(messages, batchId, now, input.config);
  const relations = inferRelations(items, now);
  const auditId = `audit_${batchId}`;
  const batch: ConversationBatch = {
    id: batchId,
    projectId: input.projectId,
    source: input.source,
    title: items[0]?.title ?? "Conversation batch",
    summary: summarizeItems(items),
    itemIds: items.map((item) => item.id),
    relationIds: relations.map((relation) => relation.id),
    auditId,
    createdAt: now
  };

  return { items, relations, batch };
}

function parseMessages(source: ConversationBatch["source"], transcriptText: string): NormalizedMessage[] {
  if (source === "claude-code") {
    return parseClaudeCodeTranscript(transcriptText);
  }

  return parseCodexTranscript(transcriptText);
}

function extractItems(
  messages: NormalizedMessage[],
  batchId: string,
  now: string,
  config?: Pick<ProjectConfig, "autoConfirm">
): ResearchItem[] {
  const counters = new Map<ResearchItemType, number>();
  const items: ResearchItem[] = [];

  for (const message of messages) {
    const extracted = extractMarkedText(message.text);

    if (!extracted) {
      continue;
    }

    const nextIndex = (counters.get(extracted.type) ?? 0) + 1;
    counters.set(extracted.type, nextIndex);

    const sourceRef: SourceRef = {
      id: `${message.id}_ref`,
      kind: "conversation",
      uri: message.id,
      title: message.role,
      excerpt: extracted.body
    };

    items.push({
      id: `${batchId}_${extracted.type}_${nextIndex}`,
      type: extracted.type,
      title: makeTitle(extracted.body),
      summary: extracted.body,
      status: statusFor(extracted.type, extracted.confidence, config),
      confidence: extracted.confidence,
      sourceRefs: [sourceRef],
      createdFrom: batchId,
      createdAt: now,
      updatedAt: now
    });
  }

  return items;
}

function extractMarkedText(text: string): { type: ResearchItemType; body: string; confidence: ResearchItem["confidence"] } | undefined {
  const match = text.match(
    /^\s*(?<marker>question|q|hypothesis|claim|evidence|counterpoint|risk|test|decision)\s*[:：]\s*(?<body>.+)$/iu
  );

  if (!match?.groups) {
    return undefined;
  }

  const type = markerToType[match.groups.marker.toLowerCase()];
  const body = match.groups.body.trim();

  if (!type || body.length === 0) {
    return undefined;
  }

  return { type, body, confidence: inferConfidence(body, type) };
}

function inferConfidence(body: string, type: ResearchItemType): ResearchItem["confidence"] {
  if (/\b(high confidence|confirmed|decided|validated)\b/i.test(body)) {
    return "high";
  }
  if (/\b(low confidence|uncertain|maybe|might|可能)\b/i.test(body)) {
    return "low";
  }
  if (type === "evidence" || type === "test") {
    return "medium";
  }

  return "medium";
}

function statusFor(
  type: ResearchItemType,
  confidence: ResearchItem["confidence"],
  config?: Pick<ProjectConfig, "autoConfirm">
): ResearchItem["status"] {
  const autoConfirm = config?.autoConfirm ?? {
    enabled: true,
    acceptedTypes: ["claim", "evidence", "test"] as ResearchItemType[],
    minimumConfidence: "medium" as const
  };
  const criticalTypes: ResearchItemType[] = ["hypothesis", "risk", "decision", "counterpoint"];

  if (criticalTypes.includes(type)) {
    return "review_required";
  }

  if (
    autoConfirm.enabled &&
    autoConfirm.acceptedTypes.includes(type) &&
    confidenceRank[confidence] >= confidenceRank[autoConfirm.minimumConfidence]
  ) {
    return "accepted";
  }

  return "draft";
}

function inferRelations(items: ResearchItem[], now: string): Relation[] {
  const relations: Relation[] = [];
  const firstQuestion = items.find((item) => item.type === "question");
  const latestClaim = () => findLatest(items, ["claim", "hypothesis", "decision"]);
  const latestHypothesis = () => findLatest(items, ["hypothesis"]);

  for (const item of items) {
    if (firstQuestion && item.id !== firstQuestion.id && item.type === "hypothesis") {
      relations.push(makeRelation(firstQuestion.id, item.id, "decomposes_to", false, now, item));
      continue;
    }

    if (item.type === "evidence") {
      const target = latestBefore(items, item, ["claim", "hypothesis", "decision"]) ?? latestClaim();
      if (target) {
        relations.push(makeRelation(item.id, target.id, "supports", false, now, item));
      }
      continue;
    }

    if (item.type === "test") {
      const target = latestBefore(items, item, ["hypothesis", "claim"]) ?? latestHypothesis() ?? latestClaim();
      if (target) {
        relations.push(makeRelation(item.id, target.id, "tests", false, now, item));
      }
      continue;
    }

    if (item.type === "counterpoint") {
      const target = latestBefore(items, item, ["claim", "hypothesis", "decision"]) ?? latestClaim();
      if (target) {
        relations.push(makeRelation(item.id, target.id, "conflicts_with", true, now, item));
      }
      continue;
    }

    if (item.type === "risk") {
      const target = latestBefore(items, item, ["decision", "claim", "hypothesis"]) ?? latestClaim();
      if (target) {
        relations.push(makeRelation(item.id, target.id, "blocks", true, now, item));
      }
      continue;
    }

    if (item.type === "decision") {
      const target = latestBefore(items, item, ["claim", "evidence", "hypothesis"]);
      if (target) {
        relations.push(makeRelation(item.id, target.id, "depends_on", true, now, item));
      }
    }
  }

  const relationPrefix = items[0]?.createdFrom ?? "batch";
  return relations.map((relation, index) => ({ ...relation, id: `${relationPrefix}_rel_${index + 1}` }));
}

function makeRelation(
  from: string,
  to: string,
  type: Relation["type"],
  critical: boolean,
  now: string,
  item: ResearchItem
): Relation {
  return {
    id: "",
    from,
    to,
    type,
    strength: critical ? "strong" : "medium",
    critical,
    status: critical ? "review_required" : "draft",
    sourceRefs: item.sourceRefs,
    createdAt: now,
    updatedAt: now
  };
}

function latestBefore(
  items: ResearchItem[],
  item: ResearchItem,
  types: ResearchItemType[]
): ResearchItem | undefined {
  const index = items.findIndex((candidate) => candidate.id === item.id);
  return [...items.slice(0, Math.max(index, 0))]
    .reverse()
    .find((candidate) => types.includes(candidate.type));
}

function findLatest(items: ResearchItem[], types: ResearchItemType[]): ResearchItem | undefined {
  return [...items].reverse().find((item) => types.includes(item.type));
}

function makeTitle(body: string): string {
  const title = body.replace(/\s+/g, " ").trim();
  return title.length > 72 ? `${title.slice(0, 69)}...` : title;
}

function summarizeItems(items: ResearchItem[]): string {
  if (items.length === 0) {
    return "No marked research items were extracted from this conversation.";
  }

  const counts = items.reduce<Record<string, number>>((acc, item) => {
    acc[item.type] = (acc[item.type] ?? 0) + 1;
    return acc;
  }, {});

  return Object.entries(counts)
    .map(([type, count]) => `${count} ${type}`)
    .join(", ");
}

function makeId(prefix: string, value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return `${prefix}_${hash.toString(16)}`;
}

function makeRunSuffix(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
