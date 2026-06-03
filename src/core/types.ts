export type ResearchItemType =
  | "question"
  | "hypothesis"
  | "claim"
  | "evidence"
  | "counterpoint"
  | "risk"
  | "test"
  | "decision";

export type ResearchItemStatus =
  | "draft"
  | "accepted"
  | "review_required"
  | "contested"
  | "superseded"
  | "parked";

export type Confidence = "low" | "medium" | "high";

export type RelationType =
  | "supports"
  | "conflicts_with"
  | "depends_on"
  | "blocks"
  | "tests"
  | "decomposes_to";

export type RelationStrength = "weak" | "medium" | "strong";

export type SourceRef = {
  id: string;
  kind: "conversation" | "evidence" | "file" | "url";
  uri: string;
  title?: string;
  chunkId?: string;
  excerpt?: string;
};

export type ResearchItem = {
  id: string;
  type: ResearchItemType;
  title: string;
  summary: string;
  status: ResearchItemStatus;
  confidence: Confidence;
  sourceRefs: SourceRef[];
  createdFrom: string;
  createdAt: string;
  updatedAt: string;
};

export type Relation = {
  id: string;
  from: string;
  to: string;
  type: RelationType;
  strength: RelationStrength;
  critical: boolean;
  status: "draft" | "accepted" | "review_required";
  sourceRefs: SourceRef[];
  createdAt: string;
  updatedAt: string;
};

export type ConversationBatch = {
  id: string;
  projectId: string;
  source: "codex" | "claude-code" | "fixture";
  title: string;
  summary: string;
  itemIds: string[];
  relationIds: string[];
  auditId: string;
  createdAt: string;
};

export type AuditIssueType =
  | "missing_evidence"
  | "untested_assumption"
  | "critical_relation_review"
  | "conflict"
  | "orphan_high_weight_item";

export type AuditIssue = {
  id: string;
  type: AuditIssueType;
  title: string;
  itemIds: string[];
  relationIds: string[];
  severity: "low" | "medium" | "high";
};

export type AuditBatch = {
  id: string;
  batchId: string;
  newItemIds: string[];
  changedItemIds: string[];
  newRelationIds: string[];
  issues: AuditIssue[];
  createdAt: string;
};

export type ProjectConfig = {
  projectId: string;
  name: string;
  logSources: Array<{
    type: "codex" | "claude-code";
    path: string;
    enabled: boolean;
  }>;
  model: {
    extractor: string;
    reviewer: string;
    embedding: "local-first" | "openai" | "disabled";
  };
  autoConfirm: {
    enabled: boolean;
    acceptedTypes: ResearchItemType[];
    minimumConfidence: Confidence;
  };
  exports: {
    json: boolean;
    markdown: boolean;
    csv: boolean;
  };
};

