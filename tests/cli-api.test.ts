import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readAudits, readBatches, readItems, readRelations, writeRelations } from "../src/core/project";
import { resolveProjectConfigPath } from "../src/core/paths";
import { readJsonFile, writeJsonFile } from "../src/core/storage";
import { runCli } from "../src/cli";
import { createApp } from "../src/server";
import type { ProjectConfig } from "../src/core/types";

let tempRoots: string[] = [];

async function makeRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "decision-cli-api-"));
  process.env.DECISION_MAP_HOME = join(root, ".global-decision-map");
  tempRoots.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(tempRoots.map((root) => rm(root, { recursive: true, force: true })));
  tempRoots = [];
});

describe("decision CLI", () => {
  it("initializes, ingests, reports status, reviews, and diagnoses a project", async () => {
    const root = await makeRoot();
    const transcriptPath = join(root, "codex.jsonl");
    await writeFile(
      transcriptPath,
      [
        "User: Question: should this project track decisions?",
        "Assistant: Claim: a local graph can keep direction visible.",
        "Assistant: Evidence: the V1 schema stores source refs.",
        "Assistant: Risk: critical edges must go to review.",
        "Assistant: Test: run CLI and API smoke tests.",
        "Assistant: Decision: ship the narrow V1 console first."
      ].join("\n"),
      "utf8"
    );

    const initOut = await captureCli(["init", "--project", root]);
    const ingestOut = await captureCli([
      "ingest",
      "--project",
      root,
      "--source",
      "codex",
      "--file",
      transcriptPath
    ]);
    const statusOut = await captureCli(["status", "--project", root]);
    const reviewOut = await captureCli(["review", "--project", root]);
    const doctorOut = await captureCli(["doctor", "--project", root]);

    expect(initOut).toContain("initialized");
    expect(ingestOut).toContain("ingested");
    expect(statusOut).toContain("items: 6");
    expect(reviewOut).toContain("issues:");
    expect(doctorOut).toContain("doctor: ok");
    expect((await readItems(root)).length).toBe(6);
    expect((await readRelations(root)).length).toBeGreaterThan(0);
    expect((await readBatches(root)).length).toBe(1);
    expect((await readAudits(root)).length).toBe(1);
  });

  it("keeps ids unique when the same transcript is ingested repeatedly", async () => {
    const root = await makeRoot();
    const transcriptPath = join(root, "codex.txt");
    await writeFile(
      transcriptPath,
      [
        "User: Question: should repeated ingest be safe?",
        "Assistant: Claim: each batch needs unique graph ids.",
        "Assistant: Evidence: duplicate ids make audits ambiguous."
      ].join("\n"),
      "utf8"
    );

    await runCli(["init", "--project", root]);
    await runCli(["ingest", "--project", root, "--source", "codex", "--file", transcriptPath]);
    await runCli(["ingest", "--project", root, "--source", "codex", "--file", transcriptPath]);

    const items = await readItems(root);
    const relations = await readRelations(root);
    const batches = await readBatches(root);
    const ids = [...items.map((item) => item.id), ...relations.map((relation) => relation.id), ...batches.map((batch) => batch.id)];

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("doctor reports missing config without creating a project", async () => {
    const root = await makeRoot();
    const out = await captureCli(["doctor", "--project", root]);

    expect(out).toContain("doctor: needs attention");
    await expect(stat(resolveProjectConfigPath(root))).rejects.toMatchObject({ code: "ENOENT" });
  });
});

describe("local HTTP API", () => {
  it("serves status, graph, audits, evidence preview, and exports", async () => {
    const root = await makeRoot();
    const transcriptPath = join(root, "codex.txt");
    await writeFile(
      transcriptPath,
      [
        "User: Question: should evidence stay outside nodes?",
        "Assistant: Claim: right-side snippets preserve readability.",
        "Assistant: Evidence: source refs include excerpts.",
        "Assistant: Risk: critical evidence links can be missed.",
        "Assistant: Test: API evidence preview returns the excerpt."
      ].join("\n"),
      "utf8"
    );
    await runCli(["init", "--project", root]);
    await runCli(["ingest", "--project", root, "--source", "codex", "--file", transcriptPath]);
    const relations = await readRelations(root);
    relations[0].sourceRefs = [
      {
        id: "relation_only_ref",
        kind: "conversation",
        uri: "relation://critical-edge",
        excerpt: "relation-only source excerpt"
      }
    ];
    await writeRelations(root, relations);

    const app = createApp({ projectRoot: root });
    const server = app.listen(0);

    try {
      const baseUrl = await getBaseUrl(server);
      const status = await getJson(`${baseUrl}/api/status`);
      const graph = await getJson(`${baseUrl}/api/graph`);
      const audits = await getJson(`${baseUrl}/api/audits`);
      const evidence = await getJson(`${baseUrl}/api/evidence?refId=codex_msg_3_ref`);
      const relationEvidence = await getJson(`${baseUrl}/api/evidence?refId=codex_msg_4_ref`);
      const relationOnlyEvidence = await getJson(`${baseUrl}/api/evidence?refId=relation_only_ref`);
      const markdown = await fetch(`${baseUrl}/api/exports/markdown`).then((response) => response.text());
      const csv = await getJson(`${baseUrl}/api/exports/csv`);

      expect(status.itemCount).toBe(5);
      expect(graph.visibleItems.length).toBeLessThanOrEqual(60);
      expect(graph.relations.length).toBeGreaterThan(0);
      expect(audits[0].issues.length).toBeGreaterThan(0);
      expect(evidence.excerpt).toContain("source refs include excerpts");
      expect(relationEvidence.excerpt).toContain("critical evidence links can be missed");
      expect(relationOnlyEvidence.excerpt).toContain("relation-only source excerpt");
      expect(markdown).toContain("# Decision Map Export");
      expect(csv.items).toContain("id");
      expect(csv.relations).toContain("from");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("lists configured conversations, previews one, and imports it after selection", async () => {
    const root = await makeRoot();
    const logsDir = join(root, "logs");
    await runCli(["init", "--project", root]);
    await mkdir(logsDir, { recursive: true });
    await writeFile(
      join(logsDir, "career-route.txt"),
      [
        "User: Question: should I pick an AIGC workflow route?",
        "Assistant: Claim: UI and automation proof should be visible.",
        "Assistant: Evidence: project logs include dated discussions."
      ].join("\n"),
      "utf8"
    );
    const configPath = resolveProjectConfigPath(root);
    const config = await readJsonFile<ProjectConfig>(configPath, {} as ProjectConfig);
    config.logSources = [{ type: "codex", path: logsDir, enabled: true }];
    await writeJsonFile(configPath, config);

    const app = createApp({ projectRoot: root });
    const server = app.listen(0);

    try {
      const baseUrl = await getBaseUrl(server);
      const conversations = await getJson(`${baseUrl}/api/conversations`);
      expect(conversations[0].title).toContain("should I pick an AIGC workflow route");
      expect(conversations[0].source).toBe("codex");
      expect(conversations[0].updatedAt).toBeTruthy();

      const preview = await getJson(`${baseUrl}/api/conversations/${conversations[0].id}/preview`);
      expect(preview.messages[0].text).toContain("Question:");

      const imported = await postJson(`${baseUrl}/api/conversations/${conversations[0].id}/import`);
      expect(imported.batch.itemIds.length).toBe(3);
      expect((await readBatches(root)).length).toBe(1);
      expect((await readItems(root)).length).toBe(3);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

async function captureCli(argv: string[]): Promise<string> {
  const lines: string[] = [];
  await runCli(argv, { stdout: (line) => lines.push(line), stderr: (line) => lines.push(line) });
  return lines.join("\n");
}

async function getJson(url: string): Promise<any> {
  const response = await fetch(url);
  expect(response.status).toBe(200);
  return response.json();
}

async function postJson(url: string): Promise<any> {
  const response = await fetch(url, { method: "POST" });
  expect(response.status).toBe(200);
  return response.json();
}

async function getBaseUrl(server: ReturnType<ReturnType<typeof createApp>["listen"]>): Promise<string> {
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Server did not bind to a TCP port");
  }

  return `http://127.0.0.1:${address.port}`;
}
