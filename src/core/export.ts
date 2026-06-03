import {
  readAudits,
  readBatches,
  readItems,
  readRelations
} from "./project";
import type {
  AuditBatch,
  ConversationBatch,
  Relation,
  ResearchItem
} from "./types";

export type ProjectExportJson = {
  items: ResearchItem[];
  relations: Relation[];
  batches: ConversationBatch[];
  audits: AuditBatch[];
};

export type ProjectExportCsv = {
  items: string;
  relations: string;
};

export type ProjectExport = {
  json: ProjectExportJson;
  markdown: string;
  csv: ProjectExportCsv;
};

export async function exportProject(projectRoot: string): Promise<ProjectExport> {
  const json: ProjectExportJson = {
    items: await readItems(projectRoot),
    relations: await readRelations(projectRoot),
    batches: await readBatches(projectRoot),
    audits: await readAudits(projectRoot)
  };

  return {
    json,
    markdown: toMarkdown(json),
    csv: {
      items: toItemsCsv(json.items),
      relations: toRelationsCsv(json.relations)
    }
  };
}

function toMarkdown({ items, relations, batches, audits }: ProjectExportJson): string {
  return [
    "# Decision Map Export",
    "",
    "Markdown is a migration view, not the truth source.",
    "",
    "## Conversation Batches",
    ...batches.map((batch) => `- ${batch.id}: ${batch.title} (${batch.source})`),
    "",
    "## Research Items",
    ...items.map(
      (item) =>
        `- ${item.id} [${item.type}/${item.status}/${item.confidence}]: ${item.title}`
    ),
    "",
    "## Relations",
    ...relations.map(
      (relation) =>
        `- ${relation.id}: ${relation.from} ${relation.type} ${relation.to} (${relation.strength})`
    ),
    "",
    "## Audits",
    ...audits.map(
      (audit) => `- ${audit.id}: ${audit.issues.length} issue(s) for ${audit.batchId}`
    ),
    ""
  ].join("\n");
}

function toItemsCsv(items: ResearchItem[]): string {
  const rows = [
    ["id", "type", "title", "status", "confidence", "summary", "createdFrom"],
    ...items.map((item) => [
      item.id,
      item.type,
      item.title,
      item.status,
      item.confidence,
      item.summary,
      item.createdFrom
    ])
  ];

  return rows.map((row) => row.map(quoteCsv).join(",")).join("\n");
}

function toRelationsCsv(relations: Relation[]): string {
  const rows = [
    ["id", "from", "to", "type", "strength", "critical", "status"],
    ...relations.map((relation) => [
      relation.id,
      relation.from,
      relation.to,
      relation.type,
      relation.strength,
      String(relation.critical),
      relation.status
    ])
  ];

  return rows.map((row) => row.map(escapeCsv).join(",")).join("\n");
}

function quoteCsv(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function escapeCsv(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return quoteCsv(value);
  }

  return value;
}
