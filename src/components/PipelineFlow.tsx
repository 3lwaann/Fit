"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Award,
  Clock3,
  Lightbulb,
  MessageSquareReply,
  PenLine,
  Send,
  Users,
  XCircle,
} from "lucide-react";
import type { Insights } from "@/lib/insights";

// Your job search as a flow: Applied → Reply → Next step → Interview → Offer,
// with side branches for "no reply yet" and "rejected".
// Line thickness follows the numbers. Navy carries the main path, green marks the win,
// and grey/rose are kept for the branches that leave the path.

const TONES = {
  navy: { line: "#1b2a4a", bar: "bg-brand-600", text: "text-brand-600" },
  win: { line: "#059669", bar: "bg-emerald-500", text: "text-emerald-600" },
  waiting: { line: "#94a3b8", bar: "bg-slate-300", text: "text-slate-500" },
  rejected: { line: "#e11d48", bar: "bg-rose-400", text: "text-rose-600" },
};
type Tone = keyof typeof TONES;

type StepData = {
  label: string;
  value: number;
  note: string;
  share: number; // 0..1 of applied, drawn as a thin bar
  tone: Tone;
  icon: React.ComponentType<{ className?: string }>;
  vertical: boolean;
  delay: number;
  branch?: boolean;
};
type StepNode = Node<StepData, "step">;

const W = 140;

function StepCard({ data }: NodeProps<StepNode>) {
  const t = TONES[data.tone];
  const Icon = data.icon;
  const v = data.vertical;
  const hidden = "!h-1 !w-1 !min-w-0 !border-0 !bg-transparent";
  return (
    <div
      className={`animate-pop-in overflow-hidden rounded-xl border bg-white px-3 pb-2.5 pt-2.5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift ${
        data.branch ? "border-dashed border-slate-300" : "border-slate-200"
      }`}
      style={{ width: W, animationDelay: `${data.delay}ms` }}
    >
      <Handle type="target" position={v ? Position.Top : Position.Left} className={hidden} />
      <Handle type="target" id="t" position={v ? Position.Left : Position.Top} className={hidden} />
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[10.5px] font-medium uppercase tracking-[0.07em] text-slate-500">{data.label}</span>
        <Icon className={`h-3.5 w-3.5 shrink-0 ${t.text}`} />
      </div>
      <div className="mt-1 font-display text-[24px] font-bold leading-none tracking-[-0.03em] text-slate-950 tabular-nums">
        {data.value}
      </div>
      <div className="mt-1 truncate text-[11px] text-slate-500">{data.note}</div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`animate-reveal-x h-full rounded-full ${t.bar}`}
          style={{ width: `${Math.max(data.value ? 4 : 0, data.share * 100)}%`, animationDelay: `${data.delay + 150}ms` }}
        />
      </div>
      <Handle type="source" position={v ? Position.Bottom : Position.Right} className={hidden} />
      <Handle type="source" id="b" position={v ? Position.Right : Position.Bottom} className={hidden} />
    </div>
  );
}

const nodeTypes = { step: StepCard };

const TIPS: Record<string, string> = {
  "Got a response": "Tailor your resume to each job with Analyze & Tailor, and apply early.",
  "Assessment or interview": "Replies aren't turning into next steps. Follow up, and apply closer to your strengths.",
  Interview: "Practice for assessments and screening calls.",
  Offer: "Practice interviews and ask for feedback after each one.",
};

const SHORT: Record<string, string> = {
  Applied: "applied",
  "Got a response": "reply",
  "Assessment or interview": "next step",
  Interview: "interview",
  Offer: "offer",
};

/** The weakest step-to-step rate is where effort pays off most. */
function weakestStep(s: Insights) {
  const steps = s.funnel
    .slice(1)
    .map((f, i) => ({ ...f, from: s.funnel[i] }))
    .filter((f) => f.from.value > 0);
  return steps.length ? steps.reduce((a, b) => (b.ofPrevious < a.ofPrevious ? b : a)) : null;
}

function build(s: Insights, vertical: boolean) {
  const [applied, responded, progressed, interview, offer] = s.funnel;
  const total = applied.value || 1;
  const weak = weakestStep(s);
  const main: [string, string, number, string, Tone, StepData["icon"]][] = [
    ["applied", "Applied", applied.value, "all applications", "navy", Send],
    ["responded", "Got a reply", responded.value, `${responded.ofTotal}% of applied`, "navy", MessageSquareReply],
    [
      "progressed",
      "Next step",
      progressed.value,
      `${s.assessments} assessment${s.assessments === 1 ? "" : "s"}`,
      "navy",
      PenLine,
    ],
    ["interview", "Interview", interview.value, `${interview.ofTotal}% of applied`, "navy", Users],
    ["offer", "Offer", offer.value, `${offer.ofTotal}% of applied`, "win", Award],
  ];
  const STEP = vertical ? 156 : 224;
  const BRANCH = vertical ? 180 : 136;
  const pos = (i: number, branch = false) =>
    vertical ? { x: branch ? BRANCH : 0, y: i * STEP } : { x: i * STEP, y: branch ? BRANCH : 0 };

  const nodes: StepNode[] = main.map(([id, label, value, note, tone, icon], i) => ({
    id,
    type: "step",
    position: pos(i),
    data: { label, value, note, tone, icon, vertical, share: value / total, delay: i * 90 },
  }));
  nodes.push(
    {
      id: "waiting",
      type: "step",
      position: pos(0, true),
      data: {
        label: "No reply yet",
        value: s.awaiting,
        note: `${Math.round((s.awaiting / total) * 100)}% of applied`,
        share: s.awaiting / total,
        tone: "waiting",
        icon: Clock3,
        vertical,
        delay: 500,
        branch: true,
      },
    },
    {
      id: "rejected",
      type: "step",
      position: pos(1, true),
      data: {
        label: "Rejected",
        value: s.rejected,
        note: `${s.rejectionRate}% of applied`,
        share: s.rejected / total,
        tone: "rejected",
        icon: XCircle,
        vertical,
        delay: 580,
        branch: true,
      },
    },
  );

  const width = (v: number) => 1.5 + (v / total) * 7;
  const edges: Edge[] = main.slice(1).map(([id, label, value, , tone], i) => {
    const isWeak = weak?.label === s.funnel[i + 1].label;
    const color = TONES[tone].line;
    return {
      id: `e-${id}`,
      source: main[i][0],
      target: id,
      type: "smoothstep",
      animated: value > 0,
      label: `${s.funnel[i + 1].ofPrevious}%`,
      labelStyle: {
        fontSize: 11,
        fontWeight: 600,
        fontFamily: "var(--font-mono)",
        fill: isWeak ? "#b45309" : "#1b2a4a",
      },
      labelBgStyle: { fill: isWeak ? "#fffbeb" : "#ffffff", stroke: isWeak ? "#fcd34d" : "#e2e8f0", strokeWidth: 1 },
      labelBgPadding: [7, 4] as [number, number],
      labelBgBorderRadius: 6,
      ariaLabel: `${s.funnel[i + 1].ofPrevious}% moved from ${main[i][1]} to ${label}`,
      style: { stroke: color, strokeWidth: width(value), opacity: value ? 0.9 : 0.25 },
    };
  });
  const branch = (id: string, source: string, value: number, tone: Tone): Edge => ({
    id: `e-${id}`,
    source,
    sourceHandle: "b",
    target: id,
    targetHandle: "t",
    type: "smoothstep",
    style: {
      stroke: TONES[tone].line,
      strokeWidth: Math.max(1.25, width(value) * 0.6),
      strokeDasharray: "5 5",
      opacity: 0.7,
    },
  });
  edges.push(branch("waiting", "applied", s.awaiting, "waiting"), branch("rejected", "responded", s.rejected, "rejected"));
  return { nodes, edges };
}

function Fit({ box }: { box: React.RefObject<HTMLDivElement> }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(() => fitView({ padding: 0.1 }));
    ro.observe(box.current);
    fitView({ padding: 0.1 });
    return () => ro.disconnect();
  }, [box, fitView]);
  return null;
}

export function PipelineFlow({ s }: { s: Insights }) {
  const box = useRef<HTMLDivElement>(null);
  const [vertical, setVertical] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const on = () => setVertical(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const { nodes, edges } = useMemo(() => build(s, vertical), [s, vertical]);
  const weak = weakestStep(s);

  return (
    <div>
      <div
        ref={box}
        className={`overflow-hidden rounded-xl border border-slate-200 bg-stone-50 ${vertical ? "h-[740px]" : "h-[236px]"}`}
        aria-label="Your application pipeline"
      >
        <ReactFlowProvider>
          <ReactFlow
            key={vertical ? "v" : "h"}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.1 }}
            style={{ background: "transparent" }}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            panOnDrag={false}
            zoomOnScroll={false}
            zoomOnPinch={false}
            zoomOnDoubleClick={false}
            preventScrolling={false}
            minZoom={0.4}
            maxZoom={1.15}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="#d6d3d1" />
            <Fit box={box} />
          </ReactFlow>
        </ReactFlowProvider>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-brand-600" /> Main path
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-emerald-600" /> Offer
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0 w-4 border-t-2 border-dashed border-slate-400" /> Left the path
        </span>
        <span>Thicker line = more applications</span>
      </div>
      {weak && (
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2.5 text-[13px] leading-relaxed text-slate-700">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <span>
            <b className="font-semibold text-slate-900">Biggest drop:</b> {SHORT[weak.from.label] ?? weak.from.label} to{" "}
            {SHORT[weak.label] ?? weak.label} ({weak.ofPrevious}%). {TIPS[weak.label]}
          </span>
        </p>
      )}
    </div>
  );
}
