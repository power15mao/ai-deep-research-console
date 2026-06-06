import { useEffect, useMemo, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import type { AuditBatch, ResearchItem } from "../core/types";
import "./styles.css";

type GraphNodeTone = "clear" | "pending" | "missing" | "root";
type GraphNodeKind = "question" | "evidence" | "conclusion" | "decision" | "gap" | "action";
type GraphNodeState = "confirmed" | "exploring" | "pending_validation" | "conflict" | "pruned";
type GraphPort = "left" | "right" | "top" | "bottom";
type DrawerView = "chain" | "audit" | "drafts" | "evidence" | "api" | "conversations";

type GraphNode = {
  id: string;
  tone: GraphNodeTone;
  kind: GraphNodeKind;
  state: GraphNodeState;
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

type EvidencePreview = {
  id: string;
  source: string;
  title: string;
  excerpt: string;
  confidence: "high" | "medium" | "low";
};

type LayerFilter = {
  id: "focus" | "all" | "risk" | "evidence" | "decisions";
  label: string;
  count: number;
};

type ResearchDataset = {
  id: string;
  title: string;
  subtitle: string;
  model: string;
  focusNodeId: string;
  visibleNodeIds: string[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  chain: ChainStep[];
  drafts: ResearchItem[];
  audit: AuditBatch;
  evidence: EvidencePreview[];
  evidenceByNode: Record<string, string[]>;
  layers: LayerFilter[];
  mapProgress: string;
  inspectorLead: string;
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
type InteractionState = { kind: "pan"; startX: number; startY: number; originX: number; originY: number };
type EdgeGeometry = GraphEdge & { d: string };

const visibleNodeLimit = 60;
const graphWidth = 1580;
const graphHeight = 980;

const datasets: ResearchDataset[] = [
  {
    id: "career-route",
    title: "职业路线决策",
    subtitle: "缺口重 · 默认只看当前问题链和必要证据",
    model: "gpt-5.4",
    focusNodeId: "career-root",
    visibleNodeIds: ["career-root", "career-end2end", "career-gap", "career-decision", "career-action"],
    mapProgress: "47%",
    inspectorLead: "这个视图先回答路线是否稳：缺什么证据、哪条结论已确认、下一步该补哪块材料。",
    nodes: [
      node("career-root", "root", "question", "exploring", "问题", "这条职业路线能否形成可证明的作品集?", "把职业路线从聊天发散，压回可证明、可交付、可面试解释的判断链。", "current question · 6 sources", 86, 388, 318, 144, ["right", "bottom"]),
      node("career-end2end", "clear", "conclusion", "confirmed", "结论", "作品集必须展示端到端问题解决", "只列技能不足以证明岗位匹配，需要问题定义、数据处理、交互、部署和复盘证据。", "confirmed · strong support", 506, 166, 306, 142, ["left", "right", "bottom"]),
      node("career-market", "pending", "evidence", "pending_validation", "证据", "近三个月 JD 样本还没有补齐", "缺公开岗位证据时，路线判断容易停留在自我叙事。", "evidence · missing sample", 916, 142, 292, 132, ["left", "bottom"]),
      node("career-decision", "clear", "decision", "confirmed", "决策", "先做研究控制台，再接真实日志", "先把阅读、证据和审计工作流做成可演示系统，再把真实会话接入。", "decision · locked", 940, 398, 318, 138, ["left", "right"]),
      node("career-gap", "missing", "gap", "conflict", "缺口", "AI 工具链是否真是差异化证明?", "如果缺少业务场景，图谱和自动化可能被看成包装，而不是能力证据。", "gap · critical", 506, 594, 306, 142, ["left", "right", "top"]),
      node("career-action", "pending", "action", "exploring", "行动", "补一组面试官能快速读懂的证明材料", "把问题、证据、界面、数据来源、部署记录和复盘压成一套材料。", "next action · medium effort", 934, 660, 324, 142, ["left"]),
      node("career-pruned", "missing", "conclusion", "pruned", "已剪枝", "先堆技术名词会放大沟通成本", "这条分支不进入默认视图，只在全部关系中保留。", "pruned · low priority", 1242, 184, 264, 124, ["left"])
    ],
    edges: [
      edge("career-e1", "career-root", "career-end2end", "解释", "context", "primary", 0, 0),
      edge("career-e2", "career-end2end", "career-market", "缺证", "risk", "secondary", 1, 0),
      edge("career-e3", "career-end2end", "career-decision", "落地", "support", "primary", 1, 0),
      edge("career-e4", "career-root", "career-gap", "风险", "risk", "primary", 1, 0),
      edge("career-e5", "career-gap", "career-action", "补证", "dependency", "primary", 1, 0),
      edge("career-e6", "career-decision", "career-action", "产出", "support", "secondary", 1, 0),
      edge("career-e7", "career-market", "career-pruned", "降权", "risk", "secondary", 1, 0)
    ],
    chain: [
      { id: "q1", label: "路线目标到底是就业证明还是研究系统?", state: "done", owner: "Core" },
      { id: "q2", label: "作品集怎样证明端到端能力?", state: "current", owner: "UI" },
      { id: "q3", label: "缺哪些岗位市场证据?", state: "blocked", owner: "Evidence" },
      { id: "q4", label: "第一版材料如何压缩给面试官?", state: "queued", owner: "Action" }
    ],
    drafts: draftItems("career"),
    audit: auditBatch("career", "目标市场近三个月 JD 样本缺失", "工具链差异化结论需要反方审查"),
    evidence: [
      evidence("career-ev-1", "Codex rollout", "端到端证明要求", "路线判断必须落到可演示系统和复盘材料，而不是停在技能列表。", "high"),
      evidence("career-ev-2", "Task plan", "可见图预算", "默认图谱只显示当前路径和直接相关证据，避免一次塞满全部历史。", "high"),
      evidence("career-ev-3", "Audit note", "岗位证据缺口", "缺 JD 样本时，市场判断和作品集优先级都应保持待验证。", "medium")
    ],
    evidenceByNode: {
      "career-root": ["career-ev-1", "career-ev-2"],
      "career-end2end": ["career-ev-1"],
      "career-gap": ["career-ev-3"],
      "career-action": ["career-ev-2"]
    },
    layers: layerFilters(5, 7, 2, 2, 2)
  },
  {
    id: "map-interaction",
    title: "Research Map 前端方案",
    subtitle: "冲突重 · 保留旧画布能力，只改默认策略",
    model: "gpt-5.4",
    focusNodeId: "map-root",
    visibleNodeIds: ["map-root", "map-default", "map-rightdrag", "map-click", "map-fixed", "map-audit"],
    mapProgress: "62%",
    inspectorLead: "这个视图专门看交互冲突：哪些旧能力要保留，哪些新行为必须压住混乱。",
    nodes: [
      node("map-root", "root", "question", "exploring", "问题", "研究图谱第一屏怎样不乱成一团?", "默认不展示全量网络，而是当前路径、直接证据和待审冲突。", "current design issue", 78, 374, 320, 146, ["right"]),
      node("map-default", "clear", "decision", "confirmed", "决策", "默认只显示焦点子图", "全图可以存在，但第一屏只给当前路径和上下游一跳关系。", "locked · focus first", 506, 132, 314, 136, ["left", "right", "bottom"]),
      node("map-rightdrag", "clear", "action", "confirmed", "行动", "右键拖动画布必须始终可用", "即使从节点上按下右键，也交给画布平移，不被节点选择拦截。", "interaction · preserved", 926, 118, 316, 134, ["left"]),
      node("map-click", "pending", "action", "confirmed", "行动", "点击节点打开速览", "默认不做 hover 悬浮层，避免移动鼠标时不断弹出信息噪声。", "preview · click only", 926, 364, 316, 134, ["left", "right"]),
      node("map-fixed", "clear", "decision", "confirmed", "决策", "节点先固定住", "默认模式禁用节点拖动，后续若需要再放到编辑模式里。", "fixed · default", 506, 606, 314, 134, ["left", "right", "top"]),
      node("map-audit", "missing", "gap", "conflict", "缺口", "60 节点仍可能造成视觉压力", "需要分级：焦点、粗略、详细、全部关系，而不是一次摊开。", "gap · hierarchy", 926, 632, 316, 140, ["left"]),
      node("map-overlap", "missing", "conclusion", "pruned", "已剪枝", "纯静态样例无法证明布局质量", "临时 mock 已降级为参考，主线回到旧 React 项目。", "pruned · reference only", 1268, 360, 238, 126, ["left"])
    ],
    edges: [
      edge("map-e1", "map-root", "map-default", "默认", "support", "primary", 0, 0),
      edge("map-e2", "map-default", "map-rightdrag", "保留", "dependency", "secondary", 1, 0),
      edge("map-e3", "map-default", "map-click", "速览", "support", "primary", 1, 0),
      edge("map-e4", "map-root", "map-fixed", "约束", "support", "primary", 0, 0),
      edge("map-e5", "map-fixed", "map-audit", "分级", "dependency", "primary", 1, 0),
      edge("map-e6", "map-click", "map-overlap", "剪枝", "risk", "secondary", 1, 0)
    ],
    chain: [
      { id: "q1", label: "是否复用旧 React 项目?", state: "done", owner: "Core" },
      { id: "q2", label: "节点和画布谁优先接收拖动?", state: "current", owner: "Interaction" },
      { id: "q3", label: "粗略/详细分级如何进入默认图层?", state: "blocked", owner: "UX" },
      { id: "q4", label: "真实会话接入前如何验收视觉质量?", state: "queued", owner: "QA" }
    ],
    drafts: draftItems("map"),
    audit: auditBatch("map", "节点重叠风险需要真实浏览器截图验证", "默认 hover 悬浮会制造额外噪声"),
    evidence: [
      evidence("map-ev-1", "Old project", "Draggable graph viewport", "旧项目已有 SVG 关系层和画布平移，应保留工作能力。", "high"),
      evidence("map-ev-2", "User feedback", "默认固定节点", "节点重叠和误拖动是当前最直观的失败点。", "high"),
      evidence("map-ev-3", "UX rule", "Click preview", "悬浮层会让长图谱更吵，点击检查器更稳定。", "medium")
    ],
    evidenceByNode: {
      "map-root": ["map-ev-1", "map-ev-2"],
      "map-rightdrag": ["map-ev-1"],
      "map-fixed": ["map-ev-2"],
      "map-click": ["map-ev-3"]
    },
    layers: layerFilters(6, 7, 2, 2, 3)
  },
  {
    id: "claude-overload",
    title: "长对话迷失复盘",
    subtitle: "分支爆炸 · 抽象样例，不读取真实 06-03 大对话",
    model: "gpt-5.5 review",
    focusNodeId: "overload-root",
    visibleNodeIds: ["overload-root", "overload-drift", "overload-scribe", "overload-checkpoint", "overload-cut"],
    mapProgress: "38%",
    inspectorLead: "这个样例只表达结构压力：分支太多时，系统要强行留下主线、剪枝理由和下一步。",
    nodes: [
      node("overload-root", "root", "question", "exploring", "问题", "长时间和 AI 探讨后为什么会迷失方向?", "不是单纯模型发散，而是问题、证据、决策、行动没有被持续分层。", "current reconstruction", 92, 388, 332, 150, ["right"]),
      node("overload-drift", "missing", "gap", "conflict", "缺口", "分支数量超过人的工作记忆", "即使 AI 不飞，节点和问题量也会压垮使用者。", "human load · critical", 520, 142, 314, 140, ["left", "right", "bottom"]),
      node("overload-scribe", "clear", "decision", "confirmed", "决策", "后台 AI 先做 graph scribe", "第一阶段不是指挥研究，而是稳定记录事件、合并节点、标记冲突。", "role · locked", 948, 138, 318, 140, ["left"]),
      node("overload-checkpoint", "clear", "action", "confirmed", "行动", "每轮沉淀检查点", "把当前问题、已确认、未证、已剪枝和下一步固定成结构。", "checkpoint · required", 520, 628, 314, 140, ["left", "right", "top"]),
      node("overload-cut", "pending", "action", "exploring", "行动", "切换粗略/详细/全部", "默认粗略，点击节点后进入详细，必要时才看全部关系。", "mode · progressive", 948, 626, 318, 140, ["left"]),
      node("overload-models", "pending", "evidence", "pending_validation", "证据", "5.4-mini / 5.4 / 5.5 分工", "便宜模型抽事件，中等模型整理图，高阶模型审冲突和漂移。", "model route · draft", 1272, 384, 260, 132, ["left"])
    ],
    edges: [
      edge("overload-e1", "overload-root", "overload-drift", "原因", "risk", "primary", 0, 0),
      edge("overload-e2", "overload-drift", "overload-scribe", "需要", "dependency", "primary", 1, 0),
      edge("overload-e3", "overload-root", "overload-checkpoint", "约束", "support", "primary", 0, 0),
      edge("overload-e4", "overload-checkpoint", "overload-cut", "分级", "support", "primary", 1, 0),
      edge("overload-e5", "overload-scribe", "overload-models", "路由", "context", "secondary", 1, 0),
      edge("overload-e6", "overload-cut", "overload-models", "审查", "dependency", "secondary", 1, 0)
    ],
    chain: [
      { id: "q1", label: "到底是 AI 发散，还是人的承载量溢出?", state: "done", owner: "Diagnosis" },
      { id: "q2", label: "图谱默认应展示多少层?", state: "current", owner: "UX" },
      { id: "q3", label: "后台书记员如何避免污染主图?", state: "blocked", owner: "Backend AI" },
      { id: "q4", label: "什么时候调用 5.5 做漂移复盘?", state: "queued", owner: "Reviewer" }
    ],
    drafts: draftItems("overload"),
    audit: auditBatch("overload", "不能读取真实长对话作为前端样例", "后台 AI 首责应是记录而非指挥"),
    evidence: [
      evidence("overload-ev-1", "User constraint", "不读取真实 06-03 长对话", "前端样例只用抽象结构表达分支爆炸，不拉爆上下文。", "high"),
      evidence("overload-ev-2", "Backend routing", "三模型分工", "低成本模型抽事件，高阶模型只审关键冲突和漂移。", "medium"),
      evidence("overload-ev-3", "UX requirement", "多个分级", "粗略、详细、全部关系要能切换，默认不压迫。", "high")
    ],
    evidenceByNode: {
      "overload-root": ["overload-ev-1", "overload-ev-3"],
      "overload-scribe": ["overload-ev-2"],
      "overload-cut": ["overload-ev-3"]
    },
    layers: layerFilters(5, 6, 1, 2, 2)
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

export default function App() {
  const [activeDatasetId, setActiveDatasetId] = useState(datasets[0].id);
  const [activeDrawer, setActiveDrawer] = useState<DrawerView | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState(datasets[0].focusNodeId);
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
  const [activeLayer, setActiveLayer] = useState<LayerFilter["id"]>("focus");
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [interaction, setInteraction] = useState<InteractionState | null>(null);

  const dataset = useMemo(() => datasets.find((item) => item.id === activeDatasetId) ?? datasets[0], [activeDatasetId]);
  const nodeLookup = useMemo(() => new Map(dataset.nodes.map((item) => [item.id, item])), [dataset.nodes]);
  const nodePositions = useMemo<NodePosition>(() => Object.fromEntries(dataset.nodes.map((item) => [item.id, { x: item.x, y: item.y }])), [dataset.nodes]);
  const visibleNodeIds = useMemo(() => resolveVisibleNodes(dataset, activeLayer), [activeLayer, dataset]);
  const visibleNodes = useMemo(() => dataset.nodes.filter((item) => visibleNodeIds.has(item.id)), [dataset.nodes, visibleNodeIds]);
  const edgeGeometry = useMemo<EdgeGeometry[]>(
    () =>
      dataset.edges
        .filter((item) => visibleNodeIds.has(item.from) && visibleNodeIds.has(item.to))
        .map((item) => ({ ...item, d: buildEdgePath(item, nodePositions, nodeLookup) })),
    [dataset.edges, nodeLookup, nodePositions, visibleNodeIds]
  );
  const selectedNode = useMemo(
    () => nodeLookup.get(selectedNodeId) ?? nodeLookup.get(dataset.focusNodeId) ?? dataset.nodes[0],
    [dataset.focusNodeId, dataset.nodes, nodeLookup, selectedNodeId]
  );
  const selectedEvidence = useMemo(() => {
    const evidenceIds = dataset.evidenceByNode[selectedNode.id] ?? [];
    const items = dataset.evidence.filter((item) => evidenceIds.includes(item.id));
    return items.length > 0 ? items : dataset.evidence.slice(0, 2);
  }, [dataset.evidence, dataset.evidenceByNode, selectedNode.id]);

  const activeVisibleLimit = apiStatus?.visibleNodeLimit ?? visibleNodeLimit;
  const activeItemCount = apiStatus?.itemCount ?? dataset.nodes.length;
  const activeAuditCount = apiStatus?.auditCount ?? dataset.audit.issues.length;
  const activeDraftCount = apiStatus ? apiStatus.batchCount : dataset.drafts.length;
  const normalizedApiBase = apiBaseUrl.replace(/\/+$/, "");

  useEffect(() => {
    setSelectedNodeId(dataset.focusNodeId);
    setActiveLayer("focus");
    setPan({ x: 0, y: 0 });
  }, [dataset.focusNodeId]);

  useEffect(() => {
    if (!interaction) {
      return;
    }
    const currentInteraction = interaction;

    function handlePointerMove(event: PointerEvent) {
      setPan({
        x: currentInteraction.originX + (event.clientX - currentInteraction.startX),
        y: currentInteraction.originY + (event.clientY - currentInteraction.startY)
      });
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

  function chooseDataset(datasetId: string) {
    setActiveDatasetId(datasetId);
    setActiveDrawer(null);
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
    if (target.closest(".research-node") && event.button !== 2) {
      return;
    }

    event.preventDefault();
    setInteraction({
      kind: "pan",
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y
    });
  }

  function handleNodePointerDown(event: ReactPointerEvent<HTMLButtonElement>, nodeId: string) {
    if (event.button === 2) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    setSelectedNodeId(nodeId);
  }

  function resetGraphView() {
    setPan({ x: 0, y: 0 });
    setActiveLayer("focus");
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
        <div className="dataset-switcher" aria-label="研究样例切换">
          {datasets.map((item) => (
            <button
              aria-pressed={item.id === dataset.id}
              className={`dataset-tab ${item.id === dataset.id ? "dataset-tab--active" : ""}`}
              key={item.id}
              type="button"
              onClick={() => chooseDataset(item.id)}
            >
              <strong>{item.title}</strong>
              <span>{item.subtitle}</span>
            </button>
          ))}
        </div>
        <dl className="status-pills" aria-label="当前批次概况">
          <div>
            <dt>Lumin</dt>
            <dd>healthy</dd>
          </div>
          <div>
            <dt>model</dt>
            <dd>{dataset.model}</dd>
          </div>
          <div>
            <dt>nodes</dt>
            <dd>
              {visibleNodes.length}/{activeVisibleLimit}
            </dd>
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
            {dataset.layers.map((filter) => (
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
          <div className="layer-note">
            <strong>{dataset.title}</strong>
            <span>默认不是全图，而是当前路径加直接上下游关系。</span>
          </div>
        </aside>

        <section className="map-panel">
          <div
            className={`graph-viewport ${interaction?.kind === "pan" ? "graph-viewport--panning" : ""}`}
            data-testid="graph-viewport"
            onContextMenu={(event) => event.preventDefault()}
            onPointerDown={handleViewportPointerDown}
          >
            <div className="map-status-badge">
              <span>全局簇图工作台 · Map Canvas · 关系路由已启用</span>
              <strong>{dataset.mapProgress}</strong>
            </div>
            <div className="graph-world" style={{ transform: `translate3d(${pan.x}px, ${pan.y}px, 0)` }}>
              <svg className="relation-layer" viewBox={`0 0 ${graphWidth} ${graphHeight}`} aria-hidden="true">
                <defs>
                  {edgeGeometry.map((item) => (
                    <path id={item.id} d={item.d} key={item.id} />
                  ))}
                </defs>
                {edgeGeometry.map((item) => (
                  <g className={`relation relation--${item.tone} relation--${item.priority}`} key={item.id}>
                    <use href={`#${item.id}`} />
                    <text>
                      <textPath href={`#${item.id}`} startOffset="50%">
                        {item.label}
                      </textPath>
                    </text>
                  </g>
                ))}
              </svg>

              {visibleNodes.map((item) => {
                const position = nodePositions[item.id];
                return (
                  <button
                    aria-pressed={selectedNode.id === item.id}
                    className={`research-node research-node--${item.tone} research-node--${item.kind} research-node--state-${item.state} ${
                      selectedNode.id === item.id ? "research-node--selected" : ""
                    }`}
                    data-testid={`graph-node-${item.id}`}
                    key={item.id}
                    style={
                      {
                        width: `${item.width}px`,
                        minHeight: `${item.height}px`,
                        transform: `translate3d(${position.x}px, ${position.y}px, 0)`
                      } as CSSProperties
                    }
                    type="button"
                    onClick={() => setSelectedNodeId(item.id)}
                    onPointerDown={(event) => handleNodePointerDown(event, item.id)}
                  >
                    {item.ports.map((port, index) => (
                      <span className={`node-port node-port--${port} node-port--${index + 1}`} key={`${item.id}-${port}-${index}`} />
                    ))}
                    <div className="node-heading">
                      <span className="node-tone-mark" />
                      <strong>{item.label}</strong>
                      <span className="node-state-label">{nodeStateLabel(item.state)}</span>
                    </div>
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                    <small>{item.footer}</small>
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
          <div className="inspector-title-row">
            <span className={`type-chip type-chip--${selectedNode.kind}`}>{nodeKindLabel(selectedNode.kind)}</span>
            <span className={`confidence confidence--${selectedNode.state === "confirmed" ? "high" : "medium"}`}>
              {nodeStateLabel(selectedNode.state)}
            </span>
          </div>
          <h2>{selectedNode.title}</h2>
          <p className="inspector-lead">{dataset.inspectorLead}</p>
          <div className="inspector-priority">{nodePriorityCopy(selectedNode)}</div>
          <div className="inspector-actions" aria-label="详情入口">
            {(["evidence", "chain", "audit", "drafts", "api"] as DrawerView[]).map((view) => (
              <button
                className={activeDrawer === view || (!activeDrawer && view === "evidence") ? "inspector-chip inspector-chip--active" : "inspector-chip"}
                data-testid={view === "api" ? "api-settings-button" : `drawer-toggle-${view}`}
                key={view}
                type="button"
                onClick={() => toggleDrawer(view)}
              >
                {drawerLabels[view]}
              </button>
            ))}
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
              <p className="drawer-summary">当前焦点: {dataset.chain.find((step) => step.state === "current")?.id ?? "q2"}。问题链只保留决策主线。</p>
              <ol className="question-chain">
                {dataset.chain.map((step) => (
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
                <span>新增事项 {dataset.audit.newItemIds.length}</span>
                <span>变更事项 {dataset.audit.changedItemIds.length}</span>
                <span>新增关系 {dataset.audit.newRelationIds.length}</span>
              </div>
              <ul className="audit-list">
                {dataset.audit.issues.map((issue) => (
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
              {dataset.drafts.map((item) => (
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
            <ul className="evidence-list">
              <li className="selected-node-card">
                <div className="evidence-source">
                  <span>{selectedNode.label}</span>
                  <span>点击选中</span>
                </div>
                <h3>{selectedNode.title}</h3>
                <p>{selectedNode.body}</p>
              </li>
              {selectedEvidence.map((item) => (
                <li key={item.id}>
                  <div className="evidence-source">
                    <span>{item.source}</span>
                    <span>{item.confidence}</span>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.excerpt}</p>
                </li>
              ))}
            </ul>
          ) : null}

          {activeDrawer === "api" ? (
            <section className="drawer-body drawer-body--api">
              <div className="api-panel-main">
                <label className="api-input">
                  <span>API Base</span>
                  <input spellCheck={false} value={apiBaseUrl} onChange={(event) => setApiBaseUrl(event.target.value)} />
                </label>
                <button className="api-connect-button" data-testid="api-connect-button" type="button" onClick={connectApi} disabled={apiState === "connecting"}>
                  {apiState === "connecting" ? "连接中" : "连接"}
                </button>
              </div>
              <div className={`api-status api-status--${apiState}`}>
                <strong>{apiState === "connected" ? "已连接" : apiState === "error" ? "连接失败" : apiState === "connecting" ? "正在连接" : "样例模式"}</strong>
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
                  <button className="conversation-confirm-button" data-testid="conversation-import-confirm" type="button" onClick={importSelectedConversation} disabled={!selectedConversation}>
                    导入此对话
                  </button>
                </>
              ) : null}
              {importResult ? (
                <div className="import-result">
                  <strong>导入完成</strong>
                  <span>
                    {importResult.itemCount ?? importResult.batch.itemIds.length} items · {importResult.relationCount ?? importResult.batch.relationIds.length} relations ·{" "}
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

function resolveVisibleNodes(dataset: ResearchDataset, layer: LayerFilter["id"]) {
  if (layer === "all") {
    return new Set(dataset.nodes.map((item) => item.id));
  }
  if (layer === "risk") {
    return connectedNodeSet(dataset, (item) => item.tone === "missing" || item.state === "conflict");
  }
  if (layer === "evidence") {
    return connectedNodeSet(dataset, (item) => item.kind === "evidence" || Boolean(dataset.evidenceByNode[item.id]));
  }
  if (layer === "decisions") {
    return connectedNodeSet(dataset, (item) => item.kind === "decision" || item.kind === "action");
  }
  return new Set(dataset.visibleNodeIds);
}

function connectedNodeSet(dataset: ResearchDataset, predicate: (nodeItem: GraphNode) => boolean) {
  const ids = new Set<string>([dataset.focusNodeId]);
  for (const nodeItem of dataset.nodes) {
    if (predicate(nodeItem)) {
      ids.add(nodeItem.id);
      for (const edgeItem of dataset.edges) {
        if (edgeItem.from === nodeItem.id) {
          ids.add(edgeItem.to);
        }
        if (edgeItem.to === nodeItem.id) {
          ids.add(edgeItem.from);
        }
      }
    }
  }
  return ids;
}

function stateLabel(state: ChainStep["state"]) {
  return {
    done: "已确认",
    current: "当前",
    blocked: "阻塞",
    queued: "排队"
  }[state];
}

function nodeKindLabel(kind: GraphNodeKind) {
  return {
    question: "问题",
    evidence: "证据",
    conclusion: "结论",
    decision: "决策",
    gap: "缺口",
    action: "行动"
  }[kind];
}

function nodeStateLabel(state: GraphNodeState) {
  return {
    confirmed: "已确认",
    exploring: "探索中",
    pending_validation: "待验证",
    conflict: "冲突",
    pruned: "已剪枝"
  }[state];
}

function nodePriorityCopy(nodeItem: GraphNode) {
  const byKind: Record<GraphNodeKind, string> = {
    question: "先看还缺什么判断条件，再看已有证据是否足够推进。",
    evidence: "先看它支持或反驳了谁，再看可信度是否足够进入主链。",
    conclusion: "先看这个结论稳不稳，再看是否有反方或缺证。",
    decision: "先看替代方案比较，再看这个选择锁定了什么后续行动。",
    gap: "先看缺失证据和冲突来源，再决定补证还是剪枝。",
    action: "先看为什么要做，再看完成后能关闭哪个缺口。"
  };
  return byKind[nodeItem.kind];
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

function buildEdgePath(edgeItem: GraphEdge, nodePositions: NodePosition, nodeLookup: Map<string, GraphNode>) {
  const fromNode = nodeLookup.get(edgeItem.from);
  const toNode = nodeLookup.get(edgeItem.to);
  if (!fromNode || !toNode) {
    return "";
  }

  const from = resolvePortPosition(fromNode, nodePositions[edgeItem.from], edgeItem.fromPort);
  const to = resolvePortPosition(toNode, nodePositions[edgeItem.to], edgeItem.toPort);
  const horizontalDistance = Math.abs(to.x - from.x);
  const verticalDistance = Math.abs(to.y - from.y);
  const spread = Math.min(390, Math.max(190, horizontalDistance * 0.46 + verticalDistance * 0.1));
  const c1 = offsetControlPoint(from, spread);
  const c2 = offsetControlPoint(to, spread);

  return `M ${from.x} ${from.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${to.x} ${to.y}`;
}

function resolvePortPosition(nodeItem: GraphNode, position: { x: number; y: number }, portIndex: number) {
  const side = nodeItem.ports[portIndex] ?? "right";
  const ratio = 0.5;

  if (side === "left") {
    return { x: position.x, y: position.y + nodeItem.height * ratio, side };
  }
  if (side === "right") {
    return { x: position.x + nodeItem.width, y: position.y + nodeItem.height * ratio, side };
  }
  if (side === "top") {
    return { x: position.x + nodeItem.width * ratio, y: position.y, side };
  }
  return { x: position.x + nodeItem.width * ratio, y: position.y + nodeItem.height, side };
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

function node(
  id: string,
  tone: GraphNodeTone,
  kind: GraphNodeKind,
  state: GraphNodeState,
  label: string,
  title: string,
  body: string,
  footer: string,
  x: number,
  y: number,
  width: number,
  height: number,
  ports: GraphPort[]
): GraphNode {
  return { id, tone, kind, state, label, title, body, footer, x, y, width, height, ports };
}

function edge(
  id: string,
  from: string,
  to: string,
  label: string,
  tone: GraphEdge["tone"],
  priority: GraphEdge["priority"],
  fromPort: number,
  toPort: number
): GraphEdge {
  return { id, from, to, label, tone, priority, fromPort, toPort };
}

function evidence(id: string, source: string, title: string, excerpt: string, confidence: EvidencePreview["confidence"]): EvidencePreview {
  return { id, source, title, excerpt, confidence };
}

function layerFilters(focus: number, all: number, risk: number, evidenceCount: number, decisions: number): LayerFilter[] {
  return [
    { id: "focus", label: "当前路径", count: focus },
    { id: "all", label: "全部关系", count: all },
    { id: "risk", label: "风险 / 冲突", count: risk },
    { id: "evidence", label: "证据链", count: evidenceCount },
    { id: "decisions", label: "决策 / 行动", count: decisions }
  ];
}

function draftItems(prefix: string): ResearchItem[] {
  return [
    {
      id: `${prefix}-draft-001`,
      type: "question",
      title: "默认簇图应按问题域而不是时间线分组",
      summary: "第一屏优先回答当前研究方向是否跑偏，而不是展示完整历史。",
      status: "draft",
      confidence: "medium",
      sourceRefs: [],
      createdFrom: `${prefix}-fixture-batch`,
      createdAt: "2026-06-03T08:00:00.000Z",
      updatedAt: "2026-06-03T08:00:00.000Z"
    },
    {
      id: `${prefix}-draft-002`,
      type: "risk",
      title: "低置信边若自动确认会污染后续推理",
      summary: "冲突关系、阻塞关系和高权重决策边需要进入变更审计。",
      status: "review_required",
      confidence: "high",
      sourceRefs: [],
      createdFrom: `${prefix}-fixture-batch`,
      createdAt: "2026-06-03T08:05:00.000Z",
      updatedAt: "2026-06-03T08:05:00.000Z"
    },
    {
      id: `${prefix}-draft-003`,
      type: "decision",
      title: "V2 UI 暂不依赖真实长对话",
      summary: "先用确定性样例固定图谱交互，再接入 graph/audit/evidence HTTP API。",
      status: "accepted",
      confidence: "high",
      sourceRefs: [],
      createdFrom: `${prefix}-fixture-batch`,
      createdAt: "2026-06-03T08:10:00.000Z",
      updatedAt: "2026-06-03T08:10:00.000Z"
    }
  ];
}

function auditBatch(prefix: string, highTitle: string, mediumTitle: string): AuditBatch {
  return {
    id: `${prefix}-audit-001`,
    batchId: `${prefix}-batch-2026-06-03-ui`,
    newItemIds: [`${prefix}-draft-001`, `${prefix}-draft-002`, `${prefix}-draft-003`],
    changedItemIds: [`${prefix}-rel-014`, `${prefix}-item-021`],
    newRelationIds: [`${prefix}-rel-031`, `${prefix}-rel-032`],
    issues: [
      {
        id: `${prefix}-issue-001`,
        type: "critical_relation_review",
        title: highTitle,
        itemIds: [`${prefix}-draft-002`],
        relationIds: [`${prefix}-rel-031`],
        severity: "high"
      },
      {
        id: `${prefix}-issue-002`,
        type: "missing_evidence",
        title: mediumTitle,
        itemIds: [`${prefix}-draft-001`],
        relationIds: [],
        severity: "medium"
      }
    ],
    createdAt: "2026-06-03T08:15:00.000Z"
  };
}
