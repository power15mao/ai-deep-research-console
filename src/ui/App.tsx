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
const graphWidth = 1680;
const graphHeight = 1080;
const viewportPadding = 24;

const graphNodes: GraphNode[] = [
  {
    id: "root",
    tone: "root",
    label: "研究问题",
    title: "我要整理复杂决策中的必要联系",
    body: "从对话中导入会话、提取节点、显示全关系，并保持图谱仍然可读。",
    x: 96,
    y: 384,
    width: 324,
    height: 168,
    ports: ["right", "bottom"]
  },
  {
    id: "clear-1",
    tone: "clear",
    label: "结论明确",
    title: "节点保持轻量，详情放到右侧",
    body: "图上只显示标题、状态和少量摘要，证据、来源、审计放入详情面板。",
    x: 468,
    y: 120,
    width: 302,
    height: 164,
    ports: ["left", "right", "bottom"]
  },
  {
    id: "pending-1",
    tone: "pending",
    label: "结论待完善",
    title: "默认显示全部关系，但要分层",
    body: "关键链更实，普通关系更浅；线上的文字说明关系语义。",
    x: 860,
    y: 146,
    width: 314,
    height: 174,
    ports: ["left", "right", "bottom"]
  },
  {
    id: "clear-2",
    tone: "clear",
    label: "结论明确",
    title: "会话先预览再导入",
    body: "名称、时间、来源和片段先进入选择面板，确认后才写入研究图。",
    x: 1244,
    y: 318,
    width: 304,
    height: 164,
    ports: ["left", "top", "bottom"]
  },
  {
    id: "pending-2",
    tone: "pending",
    label: "结论待完善",
    title: "节点可有多个连接点",
    body: "同一卡片上的不同关系使用不同端口，减少线条互相覆盖。",
    x: 452,
    y: 712,
    width: 314,
    height: 170,
    ports: ["left", "right", "top"]
  },
  {
    id: "missing-1",
    tone: "missing",
    label: "信息缺失",
    title: "真实日志的标题和时间格式仍需适配",
    body: "Codex 与 Claude Code 的原始会话元数据需要分别解析和兜底。",
    x: 866,
    y: 704,
    width: 320,
    height: 176,
    ports: ["left", "right", "top"]
  },
  {
    id: "pending-3",
    tone: "pending",
    label: "结论待完善",
    title: "动画先后置",
    body: "先固定静态视觉、层级和可读性，再做连线与节点进入动效。",
    x: 1268,
    y: 818,
    width: 292,
    height: 160,
    ports: ["left", "top"]
  }
];

const graphEdges: GraphEdge[] = [
  {
    id: "edge-context",
    from: "root",
    to: "clear-1",
    label: "背景驱动",
    tone: "context",
    priority: "secondary",
    fromPort: 0,
    toPort: 0
  },
  {
    id: "edge-need",
    from: "root",
    to: "pending-2",
    label: "需求",
    tone: "context",
    priority: "secondary",
    fromPort: 1,
    toPort: 2
  },
  {
    id: "edge-support",
    from: "clear-1",
    to: "pending-1",
    label: "支持",
    tone: "support",
    priority: "primary",
    fromPort: 1,
    toPort: 0
  },
  {
    id: "edge-impact",
    from: "clear-1",
    to: "clear-2",
    label: "影响",
    tone: "support",
    priority: "primary",
    fromPort: 2,
    toPort: 0
  },
  {
    id: "edge-source",
    from: "pending-1",
    to: "missing-1",
    label: "数据来源",
    tone: "risk",
    priority: "primary",
    fromPort: 2,
    toPort: 2
  },
  {
    id: "edge-port",
    from: "pending-2",
    to: "missing-1",
    label: "多连接点",
    tone: "dependency",
    priority: "secondary",
    fromPort: 1,
    toPort: 0
  },
  {
    id: "edge-later",
    from: "missing-1",
    to: "pending-3",
    label: "后置",
    tone: "dependency",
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
  const [pan, setPan] = useState({ x: -90, y: -78 });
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
    setPan({ x: -90, y: -78 });
    setNodePositions(Object.fromEntries(graphNodes.map((node) => [node.id, { x: node.x, y: node.y }])));
  }

  return (
    <main className="console-shell console-shell--graph" aria-labelledby="console-title">
      <header className="console-header console-header--compact">
        <div>
          <p className="eyebrow">AI Deep Research Console V1</p>
          <h1 id="console-title">项目研究控制台</h1>
          <p className="header-note">主界面只保留全局簇图，问题链、审计、草稿、证据与导入都收进右侧抽屉。</p>
        </div>
        <dl className="run-strip" aria-label="当前批次概况">
          <div>
            <dt>可见节点</dt>
            <dd>
              {activeItemCount}/{activeVisibleLimit}
            </dd>
          </div>
          <div>
            <dt>待审问题</dt>
            <dd>{activeAuditCount}</dd>
          </div>
          <div>
            <dt>草稿</dt>
            <dd>{activeDraftCount}</dd>
          </div>
        </dl>
      </header>

      <section className="graph-shell" aria-label="研究控制台第一屏">
        <div className="graph-toolbar">
          <div className="graph-toolbar-main">
            <div>
              <p className="panel-kicker">Domain Map</p>
              <h2>全局簇图</h2>
            </div>
            <div className="graph-toolbar-meta">
              <span className="budget-pill">全部关系默认可见</span>
              <span className="plain-meta">当前选中: {selectedNode.title}</span>
            </div>
          </div>
          <div className="drawer-launchers" aria-label="侧边栏入口">
            <button
              className={`drawer-toggle ${activeDrawer === "chain" ? "drawer-toggle--active" : ""}`}
              data-testid="drawer-toggle-chain"
              type="button"
              onClick={() => toggleDrawer("chain")}
            >
              问题链
            </button>
            <button
              className={`drawer-toggle ${activeDrawer === "audit" ? "drawer-toggle--active" : ""}`}
              data-testid="drawer-toggle-audit"
              type="button"
              onClick={() => toggleDrawer("audit")}
            >
              变更审计
            </button>
            <button
              className={`drawer-toggle ${activeDrawer === "drafts" ? "drawer-toggle--active" : ""}`}
              data-testid="drawer-toggle-drafts"
              type="button"
              onClick={() => toggleDrawer("drafts")}
            >
              草稿区
            </button>
            <button
              className={`drawer-toggle ${activeDrawer === "evidence" ? "drawer-toggle--active" : ""}`}
              data-testid="drawer-toggle-evidence"
              type="button"
              onClick={() => toggleDrawer("evidence")}
            >
              证据预览
            </button>
            <button
              className={`drawer-toggle drawer-toggle--solid ${activeDrawer === "api" ? "drawer-toggle--active" : ""}`}
              data-testid="api-settings-button"
              type="button"
              onClick={() => toggleDrawer("api")}
            >
              API 连接
            </button>
            <button
              className={`drawer-toggle drawer-toggle--light ${activeDrawer === "conversations" ? "drawer-toggle--active" : ""}`}
              data-testid="conversation-import-button"
              type="button"
              onClick={openConversationImport}
            >
              会话导入
            </button>
          </div>
        </div>

        <div className="workspace-shell">
          <section className="graph-stage">
            <div className="stage-banner">
              <span>拖动画布浏览，拖动卡片整理；点击卡片后再去右侧看细节。</span>
              <button className="reset-view-button" type="button" onClick={resetGraphView}>
                重置视图
              </button>
            </div>
            <div
              className={`graph-viewport ${interaction?.kind === "pan" ? "graph-viewport--panning" : ""}`}
              data-testid="graph-viewport"
              onPointerDown={handleViewportPointerDown}
            >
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
                        <small>{selectedNodeId === node.id ? "当前" : "节点"}</small>
                      </div>
                      <h3>{node.title}</h3>
                      <p>{node.body}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <aside
            className={`side-drawer ${activeDrawer ? "side-drawer--open" : "side-drawer--closed"}`}
            data-testid="side-drawer"
          >
            {activeDrawer ? (
              <>
                <div className="side-drawer-heading">
                  <div>
                    <p className="panel-kicker">Inspector</p>
                    <h2>{drawerLabels[activeDrawer]}</h2>
                  </div>
                  <button className="drawer-close" type="button" onClick={() => setActiveDrawer(null)}>
                    收起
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

                {activeDrawer === "evidence" ? (
                  <>
                    <section className="selected-node-card">
                      <div className="node-heading">
                        <span className="node-tone-mark" />
                        <strong>{selectedNode.label}</strong>
                        <small>已选中</small>
                      </div>
                      <h3>{selectedNode.title}</h3>
                      <p>{selectedNode.body}</p>
                    </section>
                    <ul className="evidence-list">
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
              </>
            ) : (
              <div className="drawer-empty">
                <p className="panel-kicker">Inspector</p>
                <h2>保持主图清爽</h2>
                <p>右上角打开问题链、审计、草稿、证据、API 或会话导入。主舞台只留给图本身。</p>
              </div>
            )}
          </aside>
        </div>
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
  const spread = Math.max(96, Math.abs(to.x - from.x) * 0.32 + Math.abs(to.y - from.y) * 0.18);
  const c1 = offsetControlPoint(from, spread);
  const c2 = offsetControlPoint(to, spread);

  return `M ${from.x} ${from.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${to.x} ${to.y}`;
}

function resolvePortPosition(node: GraphNode, position: { x: number; y: number }, portIndex: number) {
  const side = node.ports[portIndex] ?? "right";
  const portsOnSide = node.ports.filter((port) => port === side).length;
  const orderOnSide = node.ports
    .slice(0, portIndex + 1)
    .filter((port) => port === side).length;
  const ratio = orderOnSide / (portsOnSide + 1);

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
