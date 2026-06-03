import { z } from "zod";

export const researchItemTypes = [
  "question",
  "hypothesis",
  "claim",
  "evidence",
  "counterpoint",
  "risk",
  "test",
  "decision"
] as const;

export const confidenceSchema = z.enum(["low", "medium", "high"]);

export const sourceRefSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["conversation", "evidence", "file", "url"]),
  uri: z.string().min(1),
  title: z.string().optional(),
  chunkId: z.string().optional(),
  excerpt: z.string().optional()
});

export const researchItemSchema = z.object({
  id: z.string().min(1),
  type: z.enum(researchItemTypes),
  title: z.string().min(1),
  summary: z.string().min(1),
  status: z.enum([
    "draft",
    "accepted",
    "review_required",
    "contested",
    "superseded",
    "parked"
  ]),
  confidence: confidenceSchema,
  sourceRefs: z.array(sourceRefSchema),
  createdFrom: z.string().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
});

export const relationSchema = z.object({
  id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  type: z.enum([
    "supports",
    "conflicts_with",
    "depends_on",
    "blocks",
    "tests",
    "decomposes_to"
  ]),
  strength: z.enum(["weak", "medium", "strong"]),
  critical: z.boolean(),
  status: z.enum(["draft", "accepted", "review_required"]),
  sourceRefs: z.array(sourceRefSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
});

export const auditIssueSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    "missing_evidence",
    "untested_assumption",
    "critical_relation_review",
    "conflict",
    "orphan_high_weight_item"
  ]),
  title: z.string().min(1),
  itemIds: z.array(z.string()),
  relationIds: z.array(z.string()),
  severity: z.enum(["low", "medium", "high"])
});

export const auditBatchSchema = z.object({
  id: z.string().min(1),
  batchId: z.string().min(1),
  newItemIds: z.array(z.string()),
  changedItemIds: z.array(z.string()),
  newRelationIds: z.array(z.string()),
  issues: z.array(auditIssueSchema),
  createdAt: z.string().datetime()
});

export const conversationBatchSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  source: z.enum(["codex", "claude-code", "fixture"]),
  title: z.string().min(1),
  summary: z.string().min(1),
  itemIds: z.array(z.string()),
  relationIds: z.array(z.string()),
  auditId: z.string().min(1),
  createdAt: z.string().datetime()
});

export const projectConfigSchema = z.object({
  projectId: z.string().min(1),
  name: z.string().min(1),
  logSources: z.array(
    z.object({
      type: z.enum(["codex", "claude-code"]),
      path: z.string().min(1),
      enabled: z.boolean()
    })
  ),
  model: z.object({
    extractor: z.string().min(1),
    reviewer: z.string().min(1),
    embedding: z.enum(["local-first", "openai", "disabled"])
  }),
  autoConfirm: z.object({
    enabled: z.boolean(),
    acceptedTypes: z.array(z.enum(researchItemTypes)),
    minimumConfidence: confidenceSchema
  }),
  exports: z.object({
    json: z.boolean(),
    markdown: z.boolean(),
    csv: z.boolean()
  })
});

