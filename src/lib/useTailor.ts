"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { post, updateAnalysis } from "./db";
import { buildPlan, canTailor, fingerprint, newState, parseCv, polishBody, type Plan, type PlanInput, type TailorState } from "./tailor";
import { loadMeaning } from "./library/meaning";
import { resumePages } from "./resumePdf";
import type { PolishResult } from "./polish";
import type { PrepNotes } from "./prep";
import type { SavedAnalysis } from "./types";

export type AiStatus = { step: "idle" | "busy" | "done" | "failed"; error?: string; dropped?: number };

/** Runs the tailoring for one checked job: the plan, the person's choices, the AI wording and saving. */
export function useTailor(analysis: SavedAnalysis, resume: string, summaries: { label: string; text: string }[], onText: (text: string) => void) {
  const { id, report, job_title: jobTitle, company, jd_text: jdText } = analysis;
  const [state, setState] = useState<TailorState | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [ai, setAi] = useState<AiStatus>({ step: "idle" });
  /** The CV changed since these choices were made. */
  const [stale, setStale] = useState(false);
  const now = useRef<{ state: TailorState | null; text: string | null }>({ state: null, text: analysis.rewrite });
  const meaning = useRef<PlanInput["meaning"]>(null);

  // ── Saving: a moment after the last change, and at once when leaving ──
  const prep = useRef(report.prep);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const waiting = useRef(false);
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (!waiting.current) return;
    waiting.current = false;
    const { state: s, text } = now.current;
    // One place writes the report, so the CV choices and the interview notes never overwrite each other.
    const next = { ...report, tailor: s ?? report.tailor, prep: prep.current };
    updateAnalysis(id, s ? { rewrite: text, report: next } : { report: next }).catch(() => {});
  }, [id, report]);
  const save = useCallback(() => {
    waiting.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 900);
  }, [flush]);
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  const input = useCallback(
    (): PlanInput => ({ cvText: resume, jobTitle, company, jdText, report, summaries, measure: resumePages, meaning: meaning.current }),
    [resume, jobTitle, company, jdText, report, summaries],
  );

  // ── Pick up where they left off ──
  useEffect(() => {
    if (!resume.trim()) return;
    const saved = report.tailor;
    let gone = false;
    loadMeaning().then((m) => {
      if (gone) return;
      meaning.current = m;
      if (now.current.state || saved?.v !== 1) return;
      if (saved.base !== fingerprint(resume)) return setStale(true);
      now.current.state = saved;
      setState(saved);
      setPlan(buildPlan(input(), saved));
      if (saved.ai) setAi({ step: "done" });
    });
    return () => {
      gone = true;
    };
  }, [resume, report.tailor, input]);

  /** Applies choices, rebuilds the CV and saves it. */
  const commit = useCallback(
    (next: TailorState, keepText = false) => {
      const p = buildPlan(input(), next);
      now.current.state = next;
      setState(next);
      setPlan(p);
      if (!keepText) {
        now.current.text = p.text;
        onText(p.text);
      }
      save();
      return p;
    },
    [input, onText, save],
  );
  const change = useCallback((patch: Partial<TailorState>) => now.current.state && commit({ ...now.current.state, ...patch, edited: false }), [commit]);

  /** Better wording from the AI for the lines on the page. The CV is already complete without it. */
  const polish = useCallback(
    async (p: Plan) => {
      setAi({ step: "busy" });
      try {
        const body = polishBody(p, input(), new Set(now.current.state?.ai?.tried));
        const r = await post<PolishResult>("/api/polish", body);
        const s = now.current.state;
        if (!s) return;
        const ai = { summaries: r.summaries.length ? r.summaries : (s.ai?.summaries ?? []), bullets: { ...s.ai?.bullets, ...r.bullets }, tried: [...(s.ai?.tried ?? []), ...body.lines.map((l) => l.id)] };
        commit({ ...s, ai }, s.edited);
        setAi({ step: "done", dropped: r.dropped });
      } catch (e) {
        setAi({ step: "failed", error: (e as Error).message });
      }
    },
    [commit, input],
  );

  const start = useCallback(async () => {
    // The language model is usually loaded by now. Don't hold the CV back for a slow connection.
    meaning.current ??= await Promise.race([loadMeaning(), new Promise<null>((r) => setTimeout(() => r(null), 2500))]);
    setStale(false);
    polish(commit(newState(resume)));
  }, [commit, polish, resume]);

  /** The text was edited by hand: keep it, and remember that so a rebuild asks first. */
  const typed = useCallback(
    (text: string) => {
      now.current.text = text;
      const s = now.current.state;
      if (s && !s.edited) {
        now.current.state = { ...s, edited: true };
        setState(now.current.state);
      }
      save();
    },
    [save],
  );

  const [notes, setNotes] = useState<PrepNotes>(report.prep ?? { notes: {}, ready: [] });
  const savePrep = useCallback(
    (n: PrepNotes) => {
      prep.current = n;
      setNotes(n);
      save();
    },
    [save],
  );

  const ready = useMemo(() => Boolean(resume.trim()) && canTailor(parseCv(resume)), [resume]);
  return {
    ready,
    state,
    plan,
    ai,
    stale,
    start,
    change,
    typed,
    prep: notes,
    savePrep,
    polish: () => plan && polish(plan),
    /** Clears every choice but keeps the AI wording that was already made. */
    reset: () => state && commit({ ...newState(resume), ai: state.ai }),
  };
}
export type Tailor = ReturnType<typeof useTailor>;
