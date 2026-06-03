import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import App from "../src/ui/App";

describe("AI Deep Research Console UI", () => {
  it("renders the V1 first-screen console panels", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);

    await act(async () => {
      createRoot(host).render(createElement(App));
    });

    for (const label of ["全局簇图", "结论明确", "结论待完善", "信息缺失", "数据来源", "多连接点", "问题链", "变更审计", "草稿区", "证据预览", "API 连接"]) {
      expect(host.textContent).toContain(label);
    }

    host.remove();
  });

  it("opens the API connection panel and loads status from the local API", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/status")) {
        return jsonResponse({
          projectId: "fixture_project",
          name: "fixture project",
          itemCount: 18,
          relationCount: 11,
          batchCount: 3,
          auditCount: 2,
          visibleNodeLimit: 60,
          model: { extractor: "gpt-5.4-mini", reviewer: "gpt-5.5", embedding: "local-first" }
        });
      }
      if (url.endsWith("/graph")) {
        return jsonResponse({
          visibleItems: [],
          hiddenItemCount: 0,
          relations: [],
          currentQuestionChain: [],
          latestAudit: null
        });
      }
      if (url.endsWith("/audits")) {
        return jsonResponse([]);
      }
      throw new Error(`unexpected fetch ${url}`);
    }) as typeof fetch;

    const host = document.createElement("div");
    document.body.appendChild(host);

    try {
      await act(async () => {
        createRoot(host).render(createElement(App));
      });

      const openButton = host.querySelector<HTMLButtonElement>("[data-testid='api-settings-button']");
      expect(openButton).not.toBeNull();

      await act(async () => {
        openButton?.click();
      });

      expect(host.textContent).toContain("API Base");
      const connectButton = host.querySelector<HTMLButtonElement>("[data-testid='api-connect-button']");
      expect(connectButton).not.toBeNull();

      await act(async () => {
        connectButton?.click();
      });

      expect(host.textContent).toContain("已连接");
      expect(host.textContent).toContain("18");
      expect(host.textContent).toContain("11");
    } finally {
      globalThis.fetch = originalFetch;
      host.remove();
    }
  });

  it("opens the conversation import panel, previews a conversation, and imports it", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/conversations")) {
        return jsonResponse([
          {
            id: "conv_1",
            source: "codex",
            title: "AIGC 岗位路线讨论",
            startedAt: "2026-06-03T09:00:00.000Z",
            updatedAt: "2026-06-03T09:20:00.000Z",
            messageCount: 6,
            path: "logs/aigc.txt",
            status: "ready"
          }
        ]);
      }
      if (url.endsWith("/conversations/conv_1/preview")) {
        return jsonResponse({
          conversation: { id: "conv_1", title: "AIGC 岗位路线讨论" },
          messages: [
            { id: "m1", role: "user", text: "Question: should I use AIGC tools?" },
            { id: "m2", role: "assistant", text: "Claim: portfolio proof matters." }
          ]
        });
      }
      if (url.endsWith("/conversations/conv_1/import") && init?.method === "POST") {
        return jsonResponse({
          batch: { id: "batch_1", itemIds: ["item_1", "item_2"], relationIds: ["rel_1"] },
          audit: { id: "audit_1", issues: [{ id: "issue_1" }] }
        });
      }
      throw new Error(`unexpected fetch ${url}`);
    }) as typeof fetch;

    const host = document.createElement("div");
    document.body.appendChild(host);

    try {
      await act(async () => {
        createRoot(host).render(createElement(App));
      });

      const openButton = host.querySelector<HTMLButtonElement>("[data-testid='conversation-import-button']");
      expect(openButton).not.toBeNull();

      await act(async () => {
        openButton?.click();
      });

      expect(host.textContent).toContain("会话导入");
      expect(host.textContent).toContain("AIGC 岗位路线讨论");
      expect(host.textContent).toContain("2026-06-03 09:20");

      const conversationButton = host.querySelector<HTMLButtonElement>("[data-testid='conversation-row-conv_1']");
      await act(async () => {
        conversationButton?.click();
      });

      expect(host.textContent).toContain("portfolio proof matters");

      const importButton = host.querySelector<HTMLButtonElement>("[data-testid='conversation-import-confirm']");
      await act(async () => {
        importButton?.click();
      });

      expect(host.textContent).toContain("导入完成");
      expect(host.textContent).toContain("2 items");
    } finally {
      globalThis.fetch = originalFetch;
      host.remove();
    }
  });
});

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
}
