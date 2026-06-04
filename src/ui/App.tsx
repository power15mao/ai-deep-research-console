import { useEffect, useMemo, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import type { AuditBatch, ResearchItem } from "../core/types";
import "./styles.css";

type GraphNodeTone = "clear" | "pending" | "missing" | "root";
type GraphPort = "left" | "right" | "top" | "bottom";
type DrawerView = "chain" | "audit" | "drafts" | "evidence" | "api" | "conversations";

type GraphNode = {
  id: string;
  tone: GraphNodeTone;
  label: string;
  title: string;
  body: string;
  footer: string;
  x: number;
  y: number;
  width: number;
  height: number;
  ports: GraphPort[];
};

type GraphEdge = {
  id: string;
  from: string;
  to: string;
  label: string;
  tone: "context" | "support" | "risk" | "dependency";
  priority: "primary" | "secondary";
  fromPort: number;
  toPort: number;
};

type ChainStep = {
  id: string;
  label: string;
  state: "done" | "current" | "blocked" | "queued";
  owner: string;
};

type ApiStatus = {
  projectId: string;
  name: string;
  itemCount: number;
  relationCount: number;
  batchCount: number;
  auditCount: number;
  visibleNodeLimit: number;
  model: {
    extractor: string;
    reviewer: string;
    embedding: string;
  };
};

type ApiConnectionState = "sample" | "connecting" | "connected" | "error";

type ConversationSummary = {
  id: string;
  source: "codex" | "claude-code";
  title: string;
  startedAt: string;
  updatedAt: string;
  messageCount: number;
  path: string;
  status: "ready" | "empty";
};

type PreviewMessage = {
  id: string;
  role: string;
  text: string;
};

type ConversationImportResult = {
  batch: {
    id: string;
    itemIds: string[];
    relationIds: string[];
  };
  audit: {
    id: string;
    issues: unknown[];
  };
  itemCount?: number;
  relationCount?: number;
};

type NodePosition = Record<string, { x: number; y: number }>;

type InteractionState =
  | { kind: "pan"; startX: number; startY: number; originX: number; originY: number }
  | { kind: "node"; nodeId: string; startX: number; startY: number; originX: number; originY: number };

type EdgeGeometry = GraphEdge & { d: string };

const visibleNodeLimit = 60;
const graphWidth = 1580;
const graphHeight = 980;
const viewportPadding = 24;

const graphNodes: GraphNode[] = [
  {
    id: "root",
    tone: "root",
    label: "研究问题",
    title: "这条职业路线能否形成可证明的作品集?",
    body: "从对话、JD、项目证据里抽取问题链，判断路线是否可执行。",
    footer: "high confidence · 6 sources",
    x: 92,
    y: 338,
    width: 302,
    height: 140,
    ports: ["right", "bottom"]
  },
  {
    id: "clear-1",
    tone: "clear",
    label: "结论明确",
    title: "作品集必须展示端到端问题解决",
    body: "单点技能不足以证明岗位匹配，需要场景、效率、交互和部署证据。",
    footer: "claim · accepted",
    x: 500,
    y: 150,
    width: 284,
    height: 134,
    ports: ["left", "right"]
  },
  {
    id: "pending-1",
    tone: "pending",
    label: "结论待完善",
    title: "AI 工具链可以成为差异化证明",
    body: "需要确认招聘市场是否真的重视自动化研究与图谱表达。",
    footer: "hypothesis · review",
    x: 850,
    y: 140,
    width: 284,
    height: 134,
    ports: ["left", "right"]
  },
  {
    id: "clear-2",
    tone: "clear",
    label: "结论明确",
    title: "先做研究控制台，再接真实日志",
    body: "先把阅读、证据和审计工作流做成可靠扩展框架。",
    footer: "decision · locked",
    x: 1038,
    y: 338,
    width: 302,
    height: 138,
    ports: ["left"]
  },
  {
    id: "pending-2",
    tone: "pending",
    label: "待验证",
    title: "需要一组能被面试官快速理解的证明材料",
    body: "包括问题定义、交互原型、数据来源、部署记录和复盘。",
    footer: "test · medium",
    x: 92,
    y: 622,
    width: 302,
    height: 138,
    ports: ["left", "right"]
  },
  {
    id: "missing-1",
    tone: "missing",
    label: "信息缺失",
    title: "缺少目标市场近三个月 JD 样本",
    body: "需要公开岗位证据来确认技能组合和作品集证明强度。",
    footer: "evidence gap",
    x: 500,
    y: 520,
    width: 284,
    height: 134,
    ports: ["left", "right"]
  },
  {
    id: "pending-3",
    tone: "missing",
    label: "冲突风险",
    title: "路线可能过度依赖工具叙事",
    body: "如果缺少真实业务场景，图谱和自动化会被看成包装。",
    footer: "risk · critical",
    x: 850,
    y: 520,
    width: 284,
    height: 134,
    ports: ["left", "right"]
  }
];

const graphEdges: GraphEdge[] = [
  {
    id: "edge-context",
    from: "root",
    to: "clear-1",
    label: "解释",
    tone: "context",
    priority: "secondary",
    fromPort: 0,
    toPort: 0
  },
  {
    id: "edge-need",
    from: "root",
    to: "pending-2",
    label: "证据材料",
    tone: "dependency",
    priority: "secondary",
    fromPort: 1,
    toPort: 0
  },
  {
    id: "edge-support",
    from: "clear-1",
    to: "pending-1",
    label: "延展",
    tone: "support",
    priority: "primary",
    fromPort: 1,
    toPort: 0
  },
  {
    id: "edge-impact",
    from: "clear-1",
    to: "clear-2",
    label: "包含",
    tone: "support",
    priority: "primary",
    fromPort: 1,
    toPort: 0
  },
  {
    id: "edge-source",
    from: "pending-1",
    to: "missing-1",
    label: "风险",
    tone: "risk",
    priority: "primary",
    fromPort: 1,
    toPort: 0
  },
  {
    id: "edge-port",
    from: "pending-2",
    to: "missing-1",
    label: "补证",
    tone: "dependency",
    priority: "secondary",
    fromPort: 1,
    toPort: 0
  },
  {
    id: "edge-later",
    from: "missing-1",
    to: "pending-3",
    label: "风险",
    tone: "risk",
    priority: "secondary",
    fromPort: 1,
    toPort: 0
  }
];

const currentChain: ChainStep[] = [
  { id: "q1", label: "V1 是否先服务项目级日志审计？", state: "done", owner: "Core" },
  { id: "q2", label: "默认图谱怎样控制在 60 节点以内？", state: "current", owner: "UI" },
  { id: "q3", label: "哪些关系必须进入人工复核？", state: "blocked", owner: "Audit" },
  { id: "q4", label: "证据预览是否需要原文跳转？", state: "queued", owner: "API" }
];

const draftItems: ResearchItem[] = [
  {
    id: "draft-001",
    type: "question",
    title: "默认簇图应按问题域而不是时间线分组",
    summary: "第一屏优先回答当前研究方向是否跑偏，而不是展示完整历史。",
    status: "draft",
    confidence: "medium",
    sourceRefs: [],
    createdFrom: "fixture-batch-2026-06-03",
    createdAt: "2026-06-03T08:00:00.000Z",
    updatedAt: "2026-06-03T08:00:00.000Z"
  },
  {
    id: "draft-002",
    type: "risk",
    title: "低置信边若自动确认会污染后续推理",
    summary: "冲突关系、阻塞关系和高权重决策边需要进入变更审计。",
    status: "review_required",
    confidence: "high",
    sourceRefs: [],
    createdFrom: "fixture-batch-2026-06-03",
    createdAt: "2026-06-03T08:05:00.000Z",
    updatedAt: "2026-06-03T08:05:00.000Z"
  },
  {
    id: "draft-003",
    type: "decision",
    title: "V1 UI 暂不依赖 API",
    summary: "先用确定性样例数据固定验收，再接入 graph/audit/evidence HTTP API。",
    status: "accepted",
    confidence: "high",
    sourceRefs: [],
    createdFrom: "fixture-batch-2026-06-03",
    createdAt: "2026-06-03T08:10:00.000Z",
    updatedAt: "2026-06-03T08:10:00.000Z"
  }
];

const auditBatch: AuditBatch = {
  id: "audit-001",
  batchId: "batch-2026-06-03-ui",
  newItemIds: ["draft-001", "draft-002", "draft-003"],
  changedItemIds: ["rel-014", "item-021"],
  newRelationIds: ["rel-031", "rel-032"],
  issues: [
    {
      id: "issue-001",
      type: "critical_relation_review",
      title: "模型路由成本结论缺少最新报价证据",
      itemIds: ["draft-002"],
      relationIds: ["rel-031"],
      severity: "high"
    },
    {
      id: "issue-002",
      type: "missing_evidence",
      title: "导出格式优先级仍停留在假设层",
      itemIds: ["draft-001"],
      relationIds: [],
      severity: "medium"
    }
  ],
  createdAt: "2026-06-03T08:15:00.000Z"
};

const evidencePreview = [
  {
    id: "ev-001",
    source: "Codex rollout",
    title: "Phase 5 UI scope",
    excerpt: "Render domain cluster overview, current question chain, audit surface, and evidence preview panel.",
    confidence: "high"
  },
  {
    id: "ev-002",
    source: "Task plan",
    title: "Visible graph budget",
    excerpt: "Keep visible graph under 60 nodes by default.",
    confidence: "high"
  },
  {
    id: "ev-003",
    source: "UI agent constraint",
    title: "No API dependency",
    excerpt: "Use deterministic sample data for now; no API dependency yet.",
    confidence: "medium"
  }
];

const drawerLabels: Record<DrawerView, string> = {
  chain: "问题链",
  audit: "变更审计",
  drafts: "草稿区",
  evidence: "证据预览",
  api: "API 连接",
  conversations: "会话导入"
};

const layerFilters = [
  { id: "all", label: "全部关系", count: 42 },
  { id: "key", label: "关键链路", count: 12 },
  { id: "risk", label: "风险 / 冲突", count: 8 },
  { id: "evidence", label: "证据不足", count: 5 },
  { id: "questions", label: "问题链", count: 9 }
];

const nodeEvidenceMap: Record<string, string[]> = {
  root: ["ev-001", "ev-002"],
  "clear-1": ["ev-001"],
  "pending-1": ["ev-002"],
  "clear-2": ["ev-001", "ev-003"],
  "pending-2": ["ev-002"],
  "missing-1": ["ev-003"],
  "pending-3": ["ev-003"]
};

const nodeLookup = new Map(graphNodes.map((node) => [node.id, node]));

export default function App() {
  const [activeDrawer, setActiveDrawer] = useState<DrawerView | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState("root");
  const [apiBaseUrl, setApiBaseUrl] = useState("http://127.0.0.1:3217/api");
  const [apiState, setApiState] = useState<ApiConnectionState>("sample");
  const [apiError, setApiError] = useState("");
  const [apiStatus, setApiStatus] = useState<ApiStatus | null>(null);
  const [conversationError, setConversationError] = useState("");
  const [conversationLoading, setConversationLoading] = useState(false);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<ConversationSummary | null>(null);
  const [previewMessages, setPreviewMessages] = useState<PreviewMessage[]>([]);
  const [importResult, setImportResult] = useState<ConversationImportResult | null>(null);
  const [activeLayer, setActiveLayer] = useState("all");
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [interaction, setInteraction] = useState<InteractionState | null>(null);
  const [nodePositions, setNodePositions] = useState<NodePosition>(() =>
    Object.fromEntries(graphNodes.map((node) => [node.id, { x: node.x, y: node.y }]))
  );

  const activeVisibleLimit = apiStatus?.visibleNodeLimit ?? visibleNodeLimit;
  const activeItemCount = apiStatus?.itemCount ?? graphNodes.length;
  const activeAuditCount = apiStatus?.auditCount ?? auditBatch.issues.length;
  const activeDraftCount = apiStatus ? apiStatus.batchCount : draftItems.length;
  const normalizedApiBase = apiBaseUrl.replace(/\/+$/, "");

  const selectedNode = useMemo(() => nodeLookup.get(selectedNodeId) ?? graphNodes[0], [selectedNodeId]);
  const selectedEvidence = useMemo(() => {
    const evidenceIds = nodeEvidenceMap[selectedNodeId] ?? [];
    const items = evidencePreview.filter((evidence) => evidenceIds.includes(evidence.id));
    return items.length > 0 ? items : evidencePreview.slice(0, 2);
  }, [selectedNodeId]);
  const edgeGeometry = useMemo(
    () => graphEdges.map((edge) => ({ ...edge, d: buildEdgePath(edge, nodePositions) })),
    [nodePositions]
  );

  useEffect(() => {
    if (!interaction) {
      return;
    }
    const currentInteraction = interaction;

    function handlePointerMove(event: PointerEvent) {
      if (currentInteraction.kind === "pan") {
        setPan({
          x: currentInteraction.originX + (event.clientX - currentInteraction.startX),
          y: currentInteraction.originY + (event.clientY - currentInteraction.startY)
        });
        return;
      }

      const node = nodeLookup.get(currentInteraction.nodeId);
      if (!node) {
        return;
      }

      const nextX = clamp(
        currentInteraction.originX + (event.clientX - currentInteraction.startX),
        viewportPadding,
        graphWidth - node.width - viewportPadding
      );
      const nextY = clamp(
        currentInteraction.originY + (event.clientY - currentInteraction.startY),
        viewportPadding,
        graphHeight - node.height - viewportPadding
      );

      setNodePositions((previous) => ({
        ...previous,
        [currentInteraction.nodeId]: { x: nextX, y: nextY }
      }));
    }

    function handlePointerUp() {
      setInteraction(null);
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [interaction]);

  function toggleDrawer(view: DrawerView) {
    setActiveDrawer((current) => (current === view ? null : view));
    setImportResult(null);
  }

  async function connectApi() {
    setApiState("connecting");
    setApiError("");

    try {
      const [statusResponse, graphResponse, auditsResponse] = await Promise.all([
        fetch(`${normalizedApiBase}/status`),
        fetch(`${normalizedApiBase}/graph`),
        fetch(`${normalizedApiBase}/audits`)
      ]);

      for (const response of [statusResponse, graphResponse, auditsResponse]) {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
      }

      const status = (await statusResponse.json()) as ApiStatus;
      await graphResponse.json();
      await auditsResponse.json();
      setApiStatus(status);
      setApiState("connected");
      setActiveDrawer("api");
    } catch (error) {
      setApiState("error");
      setApiError((error as Error).message);
      setActiveDrawer("api");
    }
  }

  async function openConversationImport() {
    const nextIsOpen = activeDrawer !== "conversations";
    setActiveDrawer(nextIsOpen ? "conversations" : null);
    setImportResult(null);

    if (!nextIsOpen || conversations.length > 0) {
      return;
    }

    setConversationLoading(true);
    setConversationError("");
    try {
      const response = await fetch(`${normalizedApiBase}/conversations`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const loaded = (await response.json()) as ConversationSummary[];
      setConversations(loaded);
      if (loaded[0]) {
        await selectConversation(loaded[0]);
      }
    } catch (error) {
      setConversationError((error as Error).message);
    } finally {
      setConversationLoading(false);
    }
  }

  async function selectConversation(conversation: ConversationSummary) {
    setSelectedConversation(conversation);
    setImportResult(null);
    setConversationError("");
    try {
      const response = await fetch(`${normalizedApiBase}/conversations/${conversation.id}/preview`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const preview = (await response.json()) as { messages: PreviewMessage[] };
      setPreviewMessages(preview.messages);
    } catch (error) {
      setPreviewMessages([]);
      setConversationError((error as Error).message);
    }
  }

  async function importSelectedConversation() {
    if (!selectedConversation) {
      return;
    }

    setConversationError("");
    try {
      const response = await fetch(`${normalizedApiBase}/conversations/${selectedConversation.id}/import`, {
        method: "POST"
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      setImportResult((await response.json()) as ConversationImportResult);
    } catch (error) {
      setConversationError((error as Error).message);
    }
  }

  function handleViewportPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (target.closest(".research-node")) {
      return;
    }

    setInteraction({
      kind: "pan",
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y
    });
  }

  function handleNodePointerDown(event: ReactPointerEvent<HTMLButtonElement>, nodeId: string) {
    event.preventDefault();
    event.stopPropagation();

    const position = nodePositions[nodeId];
    setSelectedNodeId(nodeId);
    setInteraction({
      kind: "node",
      nodeId,
      startX: event.clientX,
      startY: event.clientY,
      originX: position.x,
      originY: position.y
    });
  }

  function resetGraphView() {
    setPan({ x: 0, y: 0 });
    setNodePositions(Object.fromEntries(graphNodes.map((node) => [node.id, { x: node.x, y: node.y }])));
  }

  return (
    <main className="workbench-shell" aria-labelledby="console-title">
      <header className="workbench-header">
        <div className="brand-lockup">
          <span className="brand-mark" />
          <div>
            <h1 id="console-title">AI Deep Research Console</h1>
            <p>Graph Workbench · UI V2 map canvas preview</p>
          </div>
        </div>
        <dl className="status-pills" aria-label="当前批次概况">
          <div>
            <dt>Lumin</dt>
            <dd>healthy</dd>
          </div>
          <div>
            <dt>model</dt>
            <dd>gpt-5.4</dd>
          </div>
          <div>
            <dt>nodes</dt>
            <dd>{activeItemCount}/{activeVisibleLimit}</dd>
          </div>
          <div>
            <dt>reviews</dt>
            <dd>{activeAuditCount}</dd>
          </div>
        </dl>
      </header>

      <section className="workbench-layout" aria-label="研究控制台第一屏">
        <aside className="layer-panel">
          <div className="layer-heading">
            <h2>研究图层</h2>
            <span>FOCUS</span>
          </div>
          <label className="layer-search">
            <span className="sr-only">搜索图层</span>
            <input placeholder="搜索问题、证据、风险..." />
          </label>
          <div className="layer-list" aria-label="关系图层">
            {layerFilters.map((filter) => (
              <button
                aria-pressed={activeLayer === filter.id}
                className={`layer-filter ${activeLayer === filter.id ? "layer-filter--active" : ""}`}
                key={filter.id}
                type="button"
                onClick={() => setActiveLayer(filter.id)}
              >
                <span>{filter.label}</span>
                <strong>{filter.count}</strong>
              </button>
            ))}
          </div>
        </aside>

        <section className="map-panel">
          <div
            className={`graph-viewport ${interaction?.kind === "pan" ? "graph-viewport--panning" : ""}`}
            data-testid="graph-viewport"
            onPointerDown={handleViewportPointerDown}
          >
            <div className="map-status-badge">
              <span>全局簇图工作台 · Map Canvas · 关系路由已启用</span>
              <strong>60%</strong>
            </div>
            <div className="graph-world" style={{ transform: `translate3d(${pan.x}px, ${pan.y}px, 0)` }}>
              <svg className="relation-layer" viewBox={`0 0 ${graphWidth} ${graphHeight}`} aria-hidden="true">
                <defs>
                  {edgeGeometry.map((edge) => (
                    <path id={edge.id} d={edge.d} key={edge.id} />
                  ))}
                </defs>
                {edgeGeometry.map((edge) => (
                  <g className={`relation relation--${edge.tone} relation--${edge.priority}`} key={edge.id}>
                    <use href={`#${edge.id}`} />
                    <text>
                      <textPath href={`#${edge.id}`} startOffset="50%">
                        {edge.label}
                      </textPath>
                    </text>
                  </g>
                ))}
              </svg>

              {graphNodes.map((node) => {
                const position = nodePositions[node.id];
                const dragging = interaction?.kind === "node" && interaction.nodeId === node.id;
                return (
                  <button
                    aria-pressed={selectedNodeId === node.id}
                    className={`research-node research-node--${node.tone} ${selectedNodeId === node.id ? "research-node--selected" : ""} ${dragging ? "research-node--dragging" : ""}`}
                    data-testid={`graph-node-${node.id}`}
                    key={node.id}
                    style={
                      {
                        width: `${node.width}px`,
                        minHeight: `${node.height}px`,
                        transform: `translate3d(${position.x}px, ${position.y}px, 0)`
                      } as CSSProperties
                    }
                    type="button"
                    onClick={() => setSelectedNodeId(node.id)}
                    onPointerDown={(event) => handleNodePointerDown(event, node.id)}
                  >
                    {node.ports.map((port, index) => (
                      <span
                        className={`node-port node-port--${port} node-port--${index + 1}`}
                        key={`${node.id}-${port}-${index}`}
                      />
                    ))}
                    <div className="node-heading">
                      <span className="node-tone-mark" />
                      <strong>{node.label}</strong>
                      <span className="node-doc-mark" aria-hidden="true" />
                    </div>
                    <h3>{node.title}</h3>
                    <p>{node.body}</p>
                    <small>{node.footer}</small>
                  </button>
                );
              })}
            </div>
            <div className="map-controls" aria-label="画布工具">
              <button className="map-control map-control--primary" type="button" onClick={resetGraphView}>
                适配视图
              </button>
              <button className="map-control" type="button" onClick={resetGraphView}>
                重置画布
              </button>
              <button className="map-control" type="button" onClick={() => setActiveDrawer("api")}>
                Provider Vault
              </button>
              <button className="map-control" type="button" onClick={() => setActiveDrawer("audit")}>
                审计队列
              </button>
            </div>
          </div>
        </section>

        <aside className="inspector-panel" data-testid="side-drawer">
          <div className="inspector-heading">
            <p className="panel-kicker">Inspector · Selected Node</p>
            <button aria-label="收起详情" type="button">
              ›
            </button>
          </div>
          <h2>{selectedNode.title}</h2>
          <p className="inspector-lead">选中节点时，右侧只讲这个节点的证据、关系和审计风险。背景节点退后，相关路径变清晰。</p>
          <div className="inspector-actions" aria-label="详情入口">
            <button
              className={activeDrawer === "evidence" || !activeDrawer ? "inspector-chip inspector-chip--active" : "inspector-chip"}
              data-testid="drawer-toggle-evidence"
              type="button"
              onClick={() => toggleDrawer("evidence")}
            >
              证据预览
            </button>
            <button
              className={activeDrawer === "chain" ? "inspector-chip inspector-chip--active" : "inspector-chip"}
              data-testid="drawer-toggle-chain"
              type="button"
              onClick={() => toggleDrawer("chain")}
            >
              问题链
            </button>
            <button
              className={activeDrawer === "audit" ? "inspector-chip inspector-chip--active" : "inspector-chip"}
              data-testid="drawer-toggle-audit"
              type="button"
              onClick={() => toggleDrawer("audit")}
            >
              变更审计
            </button>
            <button
              className={activeDrawer === "drafts" ? "inspector-chip inspector-chip--active" : "inspector-chip"}
              data-testid="drawer-toggle-drafts"
              type="button"
              onClick={() => toggleDrawer("drafts")}
            >
              草稿区
            </button>
            <button
              className={activeDrawer === "api" ? "inspector-chip inspector-chip--active" : "inspector-chip"}
              data-testid="api-settings-button"
              type="button"
              onClick={() => toggleDrawer("api")}
            >
              API 连接
            </button>
            <button
              className={activeDrawer === "conversations" ? "inspector-chip inspector-chip--active" : "inspector-chip"}
              data-testid="conversation-import-button"
              type="button"
              onClick={openConversationImport}
            >
              会话导入
            </button>
          </div>

                {activeDrawer === "chain" ? (
                  <>
                    <p className="drawer-summary">当前焦点: q2。这里看问题链，不再和主图抢第一屏空间。</p>
                    <ol className="question-chain">
                      {currentChain.map((step) => (
                        <li className={`chain-step chain-step--${step.state}`} key={step.id}>
                          <span className="chain-marker">{step.id.toUpperCase()}</span>
                          <div>
                            <strong>{step.label}</strong>
                            <span>
                              {stateLabel(step.state)} · {step.owner}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </>
                ) : null}

                {activeDrawer === "audit" ? (
                  <>
                    <div className="audit-counters">
                      <span>新增事项 {auditBatch.newItemIds.length}</span>
                      <span>变更事项 {auditBatch.changedItemIds.length}</span>
                      <span>新增关系 {auditBatch.newRelationIds.length}</span>
                    </div>
                    <ul className="audit-list">
                      {auditBatch.issues.map((issue) => (
                        <li className={`audit-issue audit-issue--${issue.severity}`} key={issue.id}>
                          <span>{issue.severity.toUpperCase()}</span>
                          <strong>{issue.title}</strong>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}

                {activeDrawer === "drafts" ? (
                  <ul className="draft-list">
                    {draftItems.map((item) => (
                      <li className="draft-card" key={item.id}>
                        <div>
                          <span className="type-chip">{typeLabel(item.type)}</span>
                          <span className={`confidence confidence--${item.confidence}`}>{item.confidence}</span>
                        </div>
                        <h3>{item.title}</h3>
                        <p>{item.summary}</p>
                      </li>
                    ))}
                  </ul>
                ) : null}

                {activeDrawer === "evidence" || !activeDrawer ? (
                  <>
                    <ul className="evidence-list">
                      <li className="selected-node-card">
                        <div className="evidence-source">
                          <span>{selectedNode.label}</span>
                          <span>已选中</span>
                        </div>
                        <h3>{selectedNode.title}</h3>
                        <p>{selectedNode.body}</p>
                      </li>
                      {selectedEvidence.map((evidence) => (
                        <li key={evidence.id}>
                          <div className="evidence-source">
                            <span>{evidence.source}</span>
                            <span>{evidence.confidence}</span>
                          </div>
                          <h3>{evidence.title}</h3>
                          <p>{evidence.excerpt}</p>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}

                {activeDrawer === "api" ? (
                  <section className="drawer-body drawer-body--api">
                    <div className="api-panel-main">
                      <label className="api-input">
                        <span>API Base</span>
                        <input
                          spellCheck={false}
                          value={apiBaseUrl}
                          onChange={(event) => setApiBaseUrl(event.target.value)}
                        />
                      </label>
                      <button
                        className="api-connect-button"
                        data-testid="api-connect-button"
                        type="button"
                        onClick={connectApi}
                        disabled={apiState === "connecting"}
                      >
                        {apiState === "connecting" ? "连接中" : "连接"}
                      </button>
                    </div>
                    <div className={`api-status api-status--${apiState}`}>
                      <strong>
                        {apiState === "connected"
                          ? "已连接"
                          : apiState === "error"
                            ? "连接失败"
                            : apiState === "connecting"
                              ? "正在连接"
                              : "样例模式"}
                      </strong>
                      <span>{apiStatus ? apiStatus.name : "使用本地确定性样例数据"}</span>
                      {apiError ? <small>{apiError}</small> : null}
                    </div>
                    {apiStatus ? (
                      <dl className="api-status-grid">
                        <div>
                          <dt>Items</dt>
                          <dd>{apiStatus.itemCount}</dd>
                        </div>
                        <div>
                          <dt>Relations</dt>
                          <dd>{apiStatus.relationCount}</dd>
                        </div>
                        <div>
                          <dt>Batches</dt>
                          <dd>{apiStatus.batchCount}</dd>
                        </div>
                        <div>
                          <dt>Model</dt>
                          <dd>{apiStatus.model.extractor}</dd>
                        </div>
                      </dl>
                    ) : null}
                  </section>
                ) : null}

                {activeDrawer === "conversations" ? (
                  <section className="drawer-body drawer-body--sessions">
                    <div className="conversation-heading conversation-heading--drawer">
                      <span className="plain-meta">{conversationLoading ? "扫描中" : `${conversations.length} 条会话`}</span>
                      <span className="plain-meta">{selectedConversation ? formatDate(selectedConversation.updatedAt) : "尚未选择"}</span>
                    </div>
                    {conversationError ? <p className="conversation-error">{conversationError}</p> : null}
                    <div className="conversation-list">
                      {conversations.map((conversation) => (
                        <button
                          className={`conversation-row ${selectedConversation?.id === conversation.id ? "conversation-row--selected" : ""}`}
                          data-testid={`conversation-row-${conversation.id}`}
                          key={conversation.id}
                          type="button"
                          onClick={() => selectConversation(conversation)}
                        >
                          <span className={`source-dot source-dot--${conversation.source}`} />
                          <span>
                            <strong>{conversation.title}</strong>
                            <small>
                              {formatDate(conversation.updatedAt)} · {conversation.source} · {conversation.messageCount} messages
                            </small>
                          </span>
                        </button>
                      ))}
                    </div>
                    {selectedConversation ? (
                      <>
                        <dl className="conversation-meta">
                          <div>
                            <dt>更新时间</dt>
                            <dd>{formatDate(selectedConversation.updatedAt)}</dd>
                          </div>
                          <div>
                            <dt>来源</dt>
                            <dd>{selectedConversation.source}</dd>
                          </div>
                          <div>
                            <dt>路径</dt>
                            <dd>{selectedConversation.path}</dd>
                          </div>
                        </dl>
                        <ul className="preview-messages">
                          {previewMessages.map((message) => (
                            <li key={message.id}>
                              <span>{message.role}</span>
                              <p>{message.text}</p>
                            </li>
                          ))}
                        </ul>
                        <button
                          className="conversation-confirm-button"
                          data-testid="conversation-import-confirm"
                          type="button"
                          onClick={importSelectedConversation}
                          disabled={!selectedConversation}
                        >
                          导入此对话
                        </button>
                      </>
                    ) : null}
                    {importResult ? (
                      <div className="import-result">
                        <strong>导入完成</strong>
                        <span>
                          {importResult.itemCount ?? importResult.batch.itemIds.length} items ·{" "}
                          {importResult.relationCount ?? importResult.batch.relationIds.length} relations ·{" "}
                          {importResult.audit.issues.length} issues
                        </span>
                      </div>
                    ) : null}
                  </section>
                ) : null}
        </aside>
      </section>
    </main>
  );
}

function stateLabel(state: ChainStep["state"]) {
  return {
    done: "已确认",
    current: "当前",
    blocked: "阻塞",
    queued: "排队"
  }[state];
}

function typeLabel(type: ResearchItem["type"]) {
  return {
    question: "问题",
    hypothesis: "假设",
    claim: "主张",
    evidence: "证据",
    counterpoint: "反方",
    risk: "风险",
    test: "验证",
    decision: "决策"
  }[type];
}

function formatDate(value: string): string {
  return value.slice(0, 16).replace("T", " ");
}

function buildEdgePath(edge: GraphEdge, nodePositions: NodePosition) {
  const fromNode = nodeLookup.get(edge.from);
  const toNode = nodeLookup.get(edge.to);
  if (!fromNode || !toNode) {
    return "";
  }

  const from = resolvePortPosition(fromNode, nodePositions[edge.from], edge.fromPort);
  const to = resolvePortPosition(toNode, nodePositions[edge.to], edge.toPort);
  const horizontalDistance = Math.abs(to.x - from.x);
  const verticalDistance = Math.abs(to.y - from.y);
  const spread = Math.min(390, Math.max(190, horizontalDistance * 0.46 + verticalDistance * 0.1));
  const c1 = offsetControlPoint(from, spread);
  const c2 = offsetControlPoint(to, spread);

  return `M ${from.x} ${from.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${to.x} ${to.y}`;
}

function resolvePortPosition(node: GraphNode, position: { x: number; y: number }, portIndex: number) {
  const side = node.ports[portIndex] ?? "right";
  const ratio = 0.5;

  if (side === "left") {
    return { x: position.x, y: position.y + node.height * ratio, side };
  }
  if (side === "right") {
    return { x: position.x + node.width, y: position.y + node.height * ratio, side };
  }
  if (side === "top") {
    return { x: position.x + node.width * ratio, y: position.y, side };
  }
  return { x: position.x + node.width * ratio, y: position.y + node.height, side };
}

function offsetControlPoint(anchor: { x: number; y: number; side: GraphPort }, amount: number) {
  if (anchor.side === "left") {
    return { x: anchor.x - amount, y: anchor.y };
  }
  if (anchor.side === "right") {
    return { x: anchor.x + amount, y: anchor.y };
  }
  if (anchor.side === "top") {
    return { x: anchor.x, y: anchor.y - amount * 0.72 };
  }
  return { x: anchor.x, y: anchor.y + amount * 0.72 };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}
