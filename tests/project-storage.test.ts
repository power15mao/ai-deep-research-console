import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  initProject,
  readItems,
  readRelations,
  writeItems,
  writeRelations
} from "../src/core/project";
import type { Relation, ResearchItem } from "../src/core/types";
import { resolveProjectConfigPath } from "../src/core/paths";

let tempRoots: string[] = [];

async function makeRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "decision-console-"));
  process.env.DECISION_MAP_HOME = join(root, ".global-decision-map");
  tempRoots.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(tempRoots.map((root) => rm(root, { recursive: true, force: true })));
  tempRoots = [];
});

describe("project storage", () => {
  it("initializes project config", async () => {
    const root = await makeRoot();
    const store = await initProject(root);

    expect(store.config.exports.markdown).toBe(true);
    expect(resolveProjectConfigPath(root)).toContain(".decision-map");
  });

  it("round-trips items and relations", async () => {
    const root = await makeRoot();
    await initProject(root);
    const now = "2026-06-03T00:00:00.000Z";
    const item: ResearchItem = {
      id: "item_1",
      type: "claim",
      title: "路线需要作品集验证",
      summary: "当前路线能否成立取决于作品集是否足够证明能力。",
      status: "draft",
      confidence: "medium",
      sourceRefs: [],
      createdFrom: "batch_1",
      createdAt: now,
      updatedAt: now
    };
    const relation: Relation = {
      id: "rel_1",
      from: "item_1",
      to: "item_2",
      type: "supports",
      strength: "medium",
      critical: true,
      status: "review_required",
      sourceRefs: [],
      createdAt: now,
      updatedAt: now
    };

    await writeItems(root, [item]);
    await writeRelations(root, [relation]);

    expect(await readItems(root)).toEqual([item]);
    expect(await readRelations(root)).toEqual([relation]);
  });
});
