import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { initProject, writeAudits, writeBatches, writeItems, writeRelations } from "../src/core/project";
import { exportProject } from "../src/core/export";
import type { AuditBatch, ConversationBatch, Relation, ResearchItem } from "../src/core/types";

let roots: string[] = [];

async function makeRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "decision-export-"));
  process.env.DECISION_MAP_HOME = join(root, ".global-decision-map");
  roots.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
  roots = [];
});

describe("exportProject", () => {
  it("exports json markdown and csv views for one project", async () => {
    const root = await makeRoot();
    await initProject(root);
    const now = "2026-06-03T00:00:00.000Z";
    const item: ResearchItem = {
      id: "item_1",
      type: "claim",
      title: "Claim, with comma",
      summary: 'Export me with "quotes"',
      status: "accepted",
      confidence: "high",
      sourceRefs: [
        {
          id: "src_1",
          kind: "conversation",
          uri: "fixture://batch_1/message_1",
          excerpt: "Original source excerpt"
        }
      ],
      createdFrom: "batch_1",
      createdAt: now,
      updatedAt: now
    };
    const relation: Relation = {
      id: "rel_1",
      from: "item_1",
      to: "item_2",
      type: "supports",
      strength: "strong",
      critical: true,
      status: "review_required",
      sourceRefs: [],
      createdAt: now,
      updatedAt: now
    };
    const batch: ConversationBatch = {
      id: "batch_1",
      projectId: "decision-export",
      source: "fixture",
      title: "Batch",
      summary: "Batch summary",
      itemIds: ["item_1"],
      relationIds: ["rel_1"],
      auditId: "audit_1",
      createdAt: now
    };
    const audit: AuditBatch = {
      id: "audit_1",
      batchId: "batch_1",
      newItemIds: ["item_1"],
      changedItemIds: [],
      newRelationIds: ["rel_1"],
      issues: [],
      createdAt: now
    };

    await writeItems(root, [item]);
    await writeRelations(root, [relation]);
    await writeBatches(root, [batch]);
    await writeAudits(root, [audit]);

    const exported = await exportProject(root);

    expect(exported.json.items).toEqual([item]);
    expect(exported.json.relations).toEqual([relation]);
    expect(exported.json.batches).toEqual([batch]);
    expect(exported.json.audits).toEqual([audit]);
    expect(exported.markdown).toContain("# Decision Map Export");
    expect(exported.markdown).toContain("Markdown is a migration view, not the truth source.");
    expect(exported.markdown).toContain("## Research Items");
    expect(exported.csv.items).toContain('"item_1","claim","Claim, with comma","accepted","high"');
    expect(exported.csv.items).toContain('"Export me with ""quotes"""');
    expect(exported.csv.relations).toContain("rel_1,item_1,item_2,supports,strong,true,review_required");
  });
});
