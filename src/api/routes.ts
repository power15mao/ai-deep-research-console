import { Router } from "express";
import { getProjectStatus } from "../cli";
import { readAudits, readItems, readRelations } from "../core/project";
import { importConversation, listConversations, previewConversation } from "../pipeline/conversations";

type RouteOptions = {
  projectRoot: string;
};

export function createApiRouter({ projectRoot }: RouteOptions): Router {
  const router = Router();

  router.get("/status", async (_request, response, next) => {
    try {
      response.json(await getProjectStatus(projectRoot));
    } catch (error) {
      next(error);
    }
  });

  router.get("/graph", async (_request, response, next) => {
    try {
      const [items, relations, audits] = await Promise.all([
        readItems(projectRoot),
        readRelations(projectRoot),
        readAudits(projectRoot)
      ]);
      const visibleItems = items.slice(0, 60);
      const visibleIds = new Set(visibleItems.map((item) => item.id));

      response.json({
        visibleItems,
        hiddenItemCount: Math.max(items.length - visibleItems.length, 0),
        relations: relations.filter((relation) => visibleIds.has(relation.from) && visibleIds.has(relation.to)),
        currentQuestionChain: buildQuestionChain(visibleItems),
        latestAudit: audits.at(-1) ?? null
      });
    } catch (error) {
      next(error);
    }
  });

  router.get("/audits", async (_request, response, next) => {
    try {
      response.json(await readAudits(projectRoot));
    } catch (error) {
      next(error);
    }
  });

  router.get("/conversations", async (_request, response, next) => {
    try {
      response.json(await listConversations(projectRoot));
    } catch (error) {
      next(error);
    }
  });

  router.get("/conversations/:id/preview", async (request, response, next) => {
    try {
      response.json(await previewConversation(projectRoot, request.params.id));
    } catch (error) {
      next(error);
    }
  });

  router.post("/conversations/:id/import", async (request, response, next) => {
    try {
      response.json(await importConversation(projectRoot, request.params.id));
    } catch (error) {
      next(error);
    }
  });

  router.get("/evidence", async (request, response, next) => {
    try {
      const refId = String(request.query.refId ?? "");
      const [items, relations] = await Promise.all([readItems(projectRoot), readRelations(projectRoot)]);
      const sourceRef = [...items, ...relations]
        .flatMap((entry) => entry.sourceRefs)
        .find((ref) => ref.id === refId || ref.chunkId === refId);

      if (!sourceRef) {
        response.status(404).json({ error: "Evidence ref not found" });
        return;
      }

      response.json({
        refId: sourceRef.id,
        title: sourceRef.title ?? sourceRef.uri,
        uri: sourceRef.uri,
        excerpt: sourceRef.excerpt ?? ""
      });
    } catch (error) {
      next(error);
    }
  });

  router.get("/exports/:format", async (request, response, next) => {
    try {
      const { exportProject } = await import("../core/export");
      const format = String(request.params.format);
      const exported = await exportProject(projectRoot);

      if (format === "json") {
        response.type(contentTypeFor(format)).send(JSON.stringify(exported.json, null, 2));
        return;
      }
      if (format === "csv") {
        response.json(exported.csv);
        return;
      }
      if (format === "markdown") {
        response.type(contentTypeFor(format)).send(exported.markdown);
        return;
      }

      response.status(404).json({ error: `Unknown export format: ${format}` });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

function buildQuestionChain(items: Awaited<ReturnType<typeof readItems>>): string[] {
  const chainOrder = ["question", "hypothesis", "evidence", "counterpoint", "risk", "test", "decision"];

  return chainOrder
    .map((type) => items.find((item) => item.type === type)?.id)
    .filter((id): id is string => Boolean(id));
}

function contentTypeFor(format: string): string {
  if (format === "json") {
    return "application/json";
  }
  if (format === "csv") {
    return "text/csv";
  }
  return "text/markdown";
}
