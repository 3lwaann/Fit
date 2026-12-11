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

// Your job search as a flow: Applied → Response → Assessment/interview → Interview → Offer,
// with branches for "no reply yet" and "rejected". Line thickness follows the numbers.

const TONES = {
  indigo: {
    hex: "#6366f1",
    chip: "bg-indigo-50 text-indigo-600",
    ring: "ring-indigo-100",
  },
  sky: { hex: "#0ea5e9", chip: "bg-sky-50 text-sky-600", ring: "ring-sky-100" },
  violet: {
    hex: "#8b5cf6",
    chip: "bg-violet-50 text-violet-600",
    ring: "ring-violet-100",
  },
  amber: {
    hex: "#f59e0b",
    chip: "bg-amber-50 text-amber-600",
    ring: "ring-amber-100",
  },
  emerald: {
    hex: "#10b981",
    chip: "bg-emerald-50 text-emerald-600",
    ring: "ring-emerald-100",
  },
  rose: {
    hex: "#f43f5e",
    chip: "bg-rose-50 text-rose-600",
    ring: "ring-rose-100",
  },
  slate: {
    hex: "#94a3b8",
    chip: "bg-slate-100 text-slate-500",
    ring: "ring-slate-100",
  },
};
type Tone = keyof typeof TONES;

type StepData = {
  label: string;
  value: number;
  note: string;
  tone: Tone;
  icon: React.ComponentType<{ className?: string }>;
  vertical: boolean;
  delay: number;
};
type StepNode = Node<StepData, "step">;

const W = 124;

function StepCard({ data }: NodeProps<StepNode>) {
  const t = TONES[data.tone];
  const Icon = data.icon;
  const v = data.vertical;
  const hidden = "!h-1 !w-1 !min-w-0 !border-0 !bg-transparent";
  return (
    <div
      className={`animate-fade-up rounded-2xl bg-white px-3 py-2.5 shadow-card ring-1 ${t.ring} transition hover:-translate-y-0.5 hover:shadow-lift`}
      style={{ width: W, animationDelay: `${data.delay}ms` }}
    >
      <Handle
        type="target"
        position={v ? Position.Top : Position.Left}
        className={hidden}
      />
      <Handle
        type="target"
        id="t"
        position={v ? Position.Left : Position.Top}
        className={hidden}
      />
      <div className="flex items-center gap-1.5">
        <span className={`rounded-lg p-1 ${t.chip}`}>
          <Icon className="h-3.5 w-3.5" />
        </span>
        <span className="truncate text-[11px] font-semibold text-slate-500">
          {data.label}
        </span>
      </div>
      <div className="mt-1 text-xl font-extrabold tabular-nums text-slate-900">
        {data.value}
      </div>
      <div className="truncate text-[11px] text-slate-400">{data.note}</div>
      <Handle
        type="source"
        position={v ? Position.Bottom : Position.Right}
        className={hidden}
      />
      <Handle
        type="source"
        id="b"
        position={v ? Position.Right : Position.Bottom}
        className={hidden}
      />
    </div>
  );
}

const nodeTypes = { step: StepCard };

function build(s: Insights, vertical: boolean) {
  const [applied, responded, progressed, interview, offer] = s.funnel;
  const total = applied.value || 1;
  const main: [string, string, number, string, Tone, StepData["icon"]][] = [
    ["applied", "Applied", applied.value, "all applications", "indigo", Send],
    [
      "responded",
      "Got a reply",
      responded.value,
      `${responded.ofTotal}% of applied`,
      "sky",
      MessageSquareReply,
    ],
    [
      "progressed",
      "Next step",
      progressed.value,
      `${s.assessments} assessment${s.assessments === 1 ? "" : "s"}`,
      "violet",
      PenLine,
    ],
    [
      "interview",
      "Interview",
      interview.value,
      `${interview.ofTotal}% of applied`,
      "amber",
      Users,
    ],
    [
      "offer",
      "Offer",
      offer.value,
      `${offer.ofTotal}% of applied`,
      "emerald",
      Award,
    ],
  ];
  const STEP = vertical ? 122 : 184;
  const BRANCH = vertical ? 164 : 128;
  const pos = (i: number, branch = false) =>
    vertical
      ? { x: branch ? BRANCH : 0, y: i * STEP }
      : { x: i * STEP, y: branch ? BRANCH : 0 };

  const nodes: StepNode[] = main.map(
    ([id, label, value, note, tone, icon], i) => ({
      id,
      type: "step",
      position: pos(i),
      data: { label, value, note, tone, icon, vertical, delay: i * 90 },
    }),
  );
  nodes.push(
    {
      id: "waiting",
      type: "step",
      position: pos(0, true),
      data: {
        label: "No reply yet",
        value: s.awaiting,
        note: `${Math.round((s.awaiting / total) * 100)}% of applied`,
        tone: "slate",
        icon: Clock3,
        vertical,
        delay: 500,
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
        tone: "rose",
        icon: XCircle,
        vertical,
        delay: 580,
      },
    },
  );

  const width = (v: number) => 1.5 + (v / total) * 5;
  const edges: Edge[] = main.slice(1).map(([id, , value, , tone], i) => ({
    id: `e-${id}`,
    source: main[i][0],
    target: id,
    type: "straight",
    animated: value > 0,
    label: `${s.funnel[i + 1].ofPrevious}%`,
    labelStyle: { fontSize: 11, fontWeight: 700, fill: TONES[tone].hex },
    labelBgStyle: { fill: "#ffffff", stroke: "#e2e8f0", strokeWidth: 1 },
    labelBgPadding: [6, 3] as [number, number],
    labelBgBorderRadius: 8,
    style: {
      stroke: TONES[tone].hex,
      strokeWidth: width(value),
      opacity: value ? 1 : 0.35,
    },
  }));
  const branch = (
    id: string,
    source: string,
    value: number,
    tone: Tone,
  ): Edge => ({
    id: `e-${id}`,
    source,
    sourceHandle: "b",
    target: id,
    targetHandle: "t",
    type: "straight",
    style: {
      stroke: TONES[tone].hex,
      strokeWidth: 1.5,
      strokeDasharray: "4 4",
      opacity: 0.7,
    },
  });
  edges.push(
    branch("waiting", "applied", s.awaiting, "slate"),
    branch("rejected", "responded", s.rejected, "rose"),
  );
  return { nodes, edges };
}

const TIPS: Record<string, string> = {
  "Got a response":
    "Tailor your resume to each job with Analyze & Tailor, and apply early.",
  "Assessment or interview":
    "Replies aren't turning into next steps. Follow up, and apply closer to your strengths.",
  Interview: "Practice for assessments and screening calls.",
  Offer: "Practice interviews and ask for feedback after each one.",
};

/** The weakest step-to-step rate is where effort pays off most. */
function weakestStep(s: Insights) {
  const steps = s.funnel
    .slice(1)
    .map((f, i) => ({ ...f, from: s.funnel[i] }))
    .filter((f) => f.from.value > 0);
  return steps.length
    ? steps.reduce((a, b) => (b.ofPrevious < a.ofPrevious ? b : a))
    : null;
}

function Fit({ box }: { box: React.RefObject<HTMLDivElement> }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(() => fitView({ padding: 0.12 }));
    ro.observe(box.current);
    fitView({ padding: 0.12 });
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
        className={`overflow-hidden rounded-xl border border-slate-100 bg-slate-50/50 ${vertical ? "h-[640px]" : "h-[250px]"}`}
        aria-label="Your application pipeline"
      >
        <ReactFlowProvider>
          <ReactFlow
            key={vertical ? "v" : "h"}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.12 }}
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
            <Background
              variant={BackgroundVariant.Dots}
              gap={18}
              size={1.2}
              color="#e2e8f0"
            />
            <Fit box={box} />
          </ReactFlow>
        </ReactFlowProvider>
      </div>
      {weak && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm leading-relaxed text-slate-700">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <span>
            <b className="text-slate-900">Biggest drop:</b> {weak.from.label} to{" "}
            {weak.label.toLowerCase()} ({weak.ofPrevious}%). {TIPS[weak.label]}
          </span>
        </p>
      )}
    </div>
  );
}
