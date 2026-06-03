import type { AuditBatch, AuditIssue, ConversationBatch, Relation, ResearchItem } from "../core/types";

type AuditInput = {
  batch: ConversationBatch;
  items: ResearchItem[];
  relations: Relation[];
};

export function createAuditBatch({ batch, items, relations }: AuditInput): AuditBatch {
  const issues: AuditIssue[] = [];
  const batchItems = items.filter((item) => batch.itemIds.includes(item.id));
  const batchRelations = relations.filter((relation) => batch.relationIds.includes(relation.id));

  for (const item of batchItems) {
    if (needsEvidence(item) && !hasSupportingEvidence(item, batchItems, batchRelations)) {
      issues.push(issue("missing_evidence", item.id, [item.id], [], "medium", `Missing evidence for ${item.type}`));
    }

    if (item.type === "hypothesis" && !isTested(item, batchRelations)) {
      issues.push(issue("untested_assumption", item.id, [item.id], [], "medium", "Hypothesis has no test relation"));
    }

    if (item.confidence === "high" && needsEvidence(item) && !hasSupportingEvidence(item, batchItems, batchRelations)) {
      issues.push(issue("orphan_high_weight_item", item.id, [item.id], [], "high", "High-confidence item lacks evidence support"));
    }
  }

  for (const relation of batchRelations) {
    if (relation.critical || relation.status === "review_required") {
      issues.push(
        issue(
          "critical_relation_review",
          relation.id,
          [relation.from, relation.to],
          [relation.id],
          "high",
          "Critical relation requires review"
        )
      );
    }

    if (relation.type === "conflicts_with") {
      issues.push(
        issue("conflict", relation.id, [relation.from, relation.to], [relation.id], "high", "Conflict relation found")
      );
    }
  }

  return {
    id: batch.auditId,
    batchId: batch.id,
    newItemIds: batch.itemIds,
    changedItemIds: [],
    newRelationIds: batch.relationIds,
    issues: dedupeIssues(issues),
    createdAt: new Date().toISOString()
  };
}

function needsEvidence(item: ResearchItem): boolean {
  return ["claim", "hypothesis", "risk", "decision"].includes(item.type);
}

function hasSupportingEvidence(
  item: ResearchItem,
  items: ResearchItem[],
  relations: Relation[]
): boolean {
  const evidenceIds = new Set(items.filter((candidate) => candidate.type === "evidence").map((candidate) => candidate.id));

  return relations.some(
    (relation) =>
      relation.type === "supports" &&
      relation.to === item.id &&
      evidenceIds.has(relation.from)
  );
}

function isTested(item: ResearchItem, relations: Relation[]): boolean {
  return relations.some((relation) => relation.type === "tests" && relation.to === item.id);
}

function issue(
  type: AuditIssue["type"],
  suffix: string,
  itemIds: string[],
  relationIds: string[],
  severity: AuditIssue["severity"],
  title: string
): AuditIssue {
  return {
    id: `issue_${type}_${suffix}`.replace(/[^a-z0-9_]+/gi, "_"),
    type,
    title,
    itemIds,
    relationIds,
    severity
  };
}

function dedupeIssues(issues: AuditIssue[]): AuditIssue[] {
  const seen = new Set<string>();
  return issues.filter((candidate) => {
    const key = `${candidate.type}:${candidate.itemIds.join(",")}:${candidate.relationIds.join(",")}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}
