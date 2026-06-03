import { describe, expect, it } from "vitest";
import {
  auditBatchSchema,
  conversationBatchSchema,
  projectConfigSchema,
  relationSchema,
  researchItemSchema
} from "../src/core/schema";

const now = "2026-06-03T00:00:00.000Z";

describe("core schemas", () => {
  it("validates a research item", () => {
    const parsed = researchItemSchema.parse({
      id: "item_1",
      type: "question",
      title: "职业路线是否成立",
      summary: "判断当前职业路线是否值得继续验证。",
      status: "draft",
      confidence: "medium",
      sourceRefs: [
        {
          id: "src_1",
          kind: "conversation",
          uri: "fixture://conversation/1",
          excerpt: "讨论路线验证。"
        }
      ],
      createdFrom: "batch_1",
      createdAt: now,
      updatedAt: now
    });

    expect(parsed.type).toBe("question");
  });

  it("rejects an invalid relation type", () => {
    expect(() =>
      relationSchema.parse({
        id: "rel_1",
        from: "item_1",
        to: "item_2",
        type: "related_to",
        strength: "medium",
        critical: false,
        status: "draft",
        sourceRefs: [],
        createdAt: now,
        updatedAt: now
      })
    ).toThrow();
  });

  it("validates batch and audit shapes", () => {
    const audit = auditBatchSchema.parse({
      id: "audit_1",
      batchId: "batch_1",
      newItemIds: ["item_1"],
      changedItemIds: [],
      newRelationIds: ["rel_1"],
      issues: [
        {
          id: "issue_1",
          type: "missing_evidence",
          title: "结论缺少证据",
          itemIds: ["item_1"],
          relationIds: [],
          severity: "high"
        }
      ],
      createdAt: now
    });

    const batch = conversationBatchSchema.parse({
      id: "batch_1",
      projectId: "project_1",
      source: "fixture",
      title: "测试会话",
      summary: "生成测试批次。",
      itemIds: ["item_1"],
      relationIds: ["rel_1"],
      auditId: audit.id,
      createdAt: now
    });

    expect(batch.auditId).toBe("audit_1");
  });

  it("validates a project config", () => {
    const config = projectConfigSchema.parse({
      projectId: "project_1",
      name: "AI 深度研究控制台",
      logSources: [
        {
          type: "codex",
          path: "C:/Users/example/.codex/sessions",
          enabled: true
        }
      ],
      model: {
        extractor: "gpt-5.4-mini",
        reviewer: "gpt-5.5",
        embedding: "local-first"
      },
      autoConfirm: {
        enabled: true,
        acceptedTypes: ["evidence", "claim"],
        minimumConfidence: "medium"
      },
      exports: {
        json: true,
        markdown: true,
        csv: true
      }
    });

    expect(config.exports.markdown).toBe(true);
  });
});

