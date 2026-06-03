import { describe, expect, it } from "vitest";
import {
  auditBatchSchema,
  conversationBatchSchema,
  relationSchema,
  researchItemSchema
} from "../src/core/schema";
import { parseClaudeCodeTranscript, parseCodexTranscript } from "../src/pipeline/adapters";
import { createAuditBatch } from "../src/pipeline/audit";
import { extractConversationBatch } from "../src/pipeline/extractor";
import type { Relation, ResearchItem } from "../src/core/types";

describe("pipeline adapters", () => {
  it("parses Codex JSONL response items into normalized messages", () => {
    const transcript = [
      JSON.stringify({
        type: "response_item",
        item: {
          type: "message",
          role: "user",
          content: [{ type: "input_text", text: "Question: should we ingest Codex logs?" }]
        }
      }),
      JSON.stringify({
        type: "response_item",
        item: {
          type: "message",
          role: "assistant",
          content: [{ type: "output_text", text: "Claim: fixture parsing is enough for V1." }]
        }
      })
    ].join("\n");

    const messages = parseCodexTranscript(transcript);

    expect(messages).toEqual([
      {
        id: "codex_msg_1",
        source: "codex",
        role: "user",
        text: "Question: should we ingest Codex logs?"
      },
      {
        id: "codex_msg_2",
        source: "codex",
        role: "assistant",
        text: "Claim: fixture parsing is enough for V1."
      }
    ]);
  });

  it("parses Claude Code speaker lines into normalized messages", () => {
    const transcript = [
      "Human: Question: what should be audited?",
      "Assistant: Evidence: the schema lists audit issue types.",
      "Assistant: Test: run vitest for pipeline coverage."
    ].join("\n");

    const messages = parseClaudeCodeTranscript(transcript);

    expect(messages.map((message) => [message.source, message.role, message.text])).toEqual([
      ["claude-code", "user", "Question: what should be audited?"],
      ["claude-code", "assistant", "Evidence: the schema lists audit issue types."],
      ["claude-code", "assistant", "Test: run vitest for pipeline coverage."]
    ]);
  });
});

describe("extractConversationBatch", () => {
  it("extracts schema-compatible research items, relations, and batch metadata", () => {
    const result = extractConversationBatch({
      projectId: "project_pipeline",
      source: "codex",
      transcriptText: [
        "User: Question: should the console ingest local logs?",
        "Assistant: Claim: deterministic extraction is sufficient for fixture tests.",
        "Assistant: Evidence: core schemas already define item and relation shapes.",
        "Assistant: Risk: unsupported transcript shapes can drop useful context.",
        "Assistant: Test: run npm test against pipeline.test.ts.",
        "Assistant: Hypothesis: marker-based extraction will be stable for V1."
      ].join("\n")
    });

    const itemTypes = result.items.map((item) => item.type);

    expect(itemTypes).toEqual(
      expect.arrayContaining(["question", "claim", "evidence", "risk", "test", "hypothesis"])
    );
    expect(result.relations.some((relation) => relation.type === "supports")).toBe(true);
    expect(result.relations.some((relation) => relation.type === "tests")).toBe(true);
    expect(conversationBatchSchema.parse(result.batch).itemIds).toEqual(
      result.items.map((item) => item.id)
    );

    for (const item of result.items) {
      expect(researchItemSchema.parse(item).createdFrom).toBe(result.batch.id);
    }
    for (const relation of result.relations) {
      expect(relationSchema.parse(relation).sourceRefs.length).toBeGreaterThan(0);
    }
  });
});

describe("createAuditBatch", () => {
  it("detects missing evidence, untested hypotheses, critical review, conflicts, and orphan high-weight items", () => {
    const now = "2026-06-03T00:00:00.000Z";
    const batch = {
      id: "batch_audit",
      projectId: "project_pipeline",
      source: "fixture" as const,
      title: "Audit fixture",
      summary: "Audit fixture batch.",
      itemIds: ["claim_1", "claim_2", "hypothesis_1", "evidence_1", "decision_1"],
      relationIds: ["rel_conflict", "rel_critical"],
      auditId: "audit_batch_audit",
      createdAt: now
    };
    const items: ResearchItem[] = [
      item("claim_1", "claim", "Unsupported claim", "Claim without evidence", "high"),
      item("claim_2", "claim", "Contested claim", "Claim with conflict", "medium"),
      item("hypothesis_1", "hypothesis", "Untested hypothesis", "Hypothesis without test", "medium"),
      item("evidence_1", "evidence", "Evidence", "Evidence conflicts with claim", "medium"),
      item("decision_1", "decision", "Orphan decision", "High confidence but unrelated", "high")
    ];
    const relations: Relation[] = [
      relation("rel_conflict", "evidence_1", "claim_2", "conflicts_with", false),
      relation("rel_critical", "claim_2", "decision_1", "depends_on", true)
    ];

    const audit = createAuditBatch({ batch, items, relations });

    expect(auditBatchSchema.parse(audit).batchId).toBe(batch.id);
    expect(audit.issues.map((issue) => issue.type)).toEqual(
      expect.arrayContaining([
        "missing_evidence",
        "untested_assumption",
        "critical_relation_review",
        "conflict",
        "orphan_high_weight_item"
      ])
    );
  });
});

function item(
  id: string,
  type: ResearchItem["type"],
  title: string,
  summary: string,
  confidence: ResearchItem["confidence"]
): ResearchItem {
  const now = "2026-06-03T00:00:00.000Z";

  return {
    id,
    type,
    title,
    summary,
    status: "draft",
    confidence,
    sourceRefs: [],
    createdFrom: "batch_audit",
    createdAt: now,
    updatedAt: now
  };
}

function relation(
  id: string,
  from: string,
  to: string,
  type: Relation["type"],
  critical: boolean
): Relation {
  const now = "2026-06-03T00:00:00.000Z";

  return {
    id,
    from,
    to,
    type,
    strength: critical ? "strong" : "medium",
    critical,
    status: "draft",
    sourceRefs: [],
    createdAt: now,
    updatedAt: now
  };
}
