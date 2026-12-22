"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { classify, layout, PAGE_SIZE, plain, type LineKind } from "@/lib/resumePdf";

/** The CV or letter exactly as the PDF will print it, redrawn at once when the text changes. */
export function PagePreview({
  text,
  letter,
  onLine,
  showChanges,
}: {
  text: string;
  letter: boolean;
  /** Called with the number of the text line that was clicked. */
  onLine?: (line: number) => void;
  /** Tint lines that just changed. */
  showChanges?: boolean;
}) {
  const { pages } = useMemo(() => layout(text, letter), [text, letter]);
  const changed = useChangedLines(text, Boolean(showChanges));

  return (
    <>
      <div className="hidden max-h-[calc(100vh-13rem)] min-h-[420px] space-y-4 overflow-auto rounded-xl bg-slate-100 p-3 sm:block sm:p-4">
        {pages.map((p, n) => (
          <svg
            key={n}
            viewBox={`0 0 ${PAGE_SIZE.w} ${PAGE_SIZE.h}`}
            className="block h-auto w-full rounded-sm bg-white shadow-sm"
            fontFamily="Helvetica, Arial, 'Liberation Sans', sans-serif"
            role="group"
            aria-label={`${letter ? "Cover letter" : "Resume"}, page ${n + 1} of ${pages.length}`}
          >
            {p.marks
              .filter((m) => changed.lines.has(m.line))
              .map((m, i) => (
                <rect key={`${changed.key}-${i}`} x={m.x - 3} y={m.y - m.size * 0.95} width={m.width + 6} height={m.size * 1.3} rx={2} className="animate-changed fill-brand-100" />
              ))}
            {p.rules.map((y, i) => (
              <line key={i} x1={p.marks[0]?.x ?? 54} x2={PAGE_SIZE.w - (p.marks[0]?.x ?? 54)} y1={y} y2={y} stroke="#b4b4b4" strokeWidth={0.6} />
            ))}
            {p.marks.map((m, i) => (
              <text
                key={i}
                x={m.x}
                y={m.y}
                fontSize={m.size}
                fontWeight={m.bold ? 700 : 400}
                fill={`rgb(${m.gray},${m.gray},${m.gray})`}
                textLength={m.width || undefined}
                lengthAdjust="spacingAndGlyphs"
                xmlSpace="preserve"
                onClick={onLine ? () => onLine(m.line) : undefined}
                className={onLine ? "cursor-pointer hover:fill-brand-600" : undefined}
              >
                {m.text}
              </text>
            ))}
          </svg>
        ))}
      </div>
      {/* On a phone a whole page is too small to read, so the same lines flow at reading size. */}
      <div className="sm:hidden">
        <Flow text={text} letter={letter} onLine={onLine} />
      </div>
    </>
  );
}

/** Lines that weren't in the text before the last change. */
function useChangedLines(text: string, on: boolean) {
  const last = useRef<string[] | null>(null);
  const [out, setOut] = useState<{ key: number; lines: Set<number> }>({ key: 0, lines: new Set() });
  useEffect(() => {
    const now = text.split("\n");
    const before = last.current ? new Set(last.current) : null;
    last.current = now;
    if (!on || !before) return;
    const lines = new Set<number>();
    now.forEach((l, i) => l.trim() && !before.has(l) && lines.add(i));
    setOut((o) => ({ key: o.key + 1, lines }));
  }, [text, on]);
  return out;
}

function Flow({ text, letter, onLine }: { text: string; letter: boolean; onLine?: (line: number) => void }) {
  const lines = letter ? text.split("\n").map((t) => ({ kind: (t.trim() ? "text" : "blank") as LineKind, text: t })) : classify(plain(text).split("\n"));
  return (
    <div className="max-h-[calc(100vh-13rem)] min-h-[420px] overflow-auto rounded-xl bg-slate-100 p-3">
      <div className="bg-white px-5 py-7 font-[Helvetica,Arial,sans-serif] text-xs leading-snug text-slate-900 shadow-sm">
        {lines.map((l, i) => {
          const tap = onLine && l.kind !== "blank" ? () => onLine(i) : undefined;
          switch (l.kind) {
            case "name":
              return <div key={i} className="text-xl font-bold">{l.text}</div>;
            case "contact":
              return <div key={i} className="text-xs text-slate-500">{l.text}</div>;
            case "heading":
              return <div key={i} className="mb-1 mt-4 border-b border-slate-300 pb-1 text-xs font-bold tracking-wide">{l.text}</div>;
            case "role":
              return <div key={i} onClick={tap} className="mt-2 font-bold">{l.text}</div>;
            case "bullet":
              return <div key={i} onClick={tap} className="relative pl-4 before:absolute before:left-1 before:content-['•']">{l.text}</div>;
            case "blank":
              return <div key={i} className="h-2" />;
            default:
              return <div key={i} onClick={tap}>{l.text}</div>;
          }
        })}
      </div>
    </div>
  );
}
