"use client";

import { useEffect, useState } from "react";
import { EMPTY_PERSONA, getPersona, savePersona } from "@/lib/store";
import type { Persona } from "@/lib/types";

const FIELDS = [
  {
    key: "roles_wanted",
    label: "Roles I enjoy / want",
    hint: "What kind of work energizes you?",
  },
  {
    key: "worker_type",
    label: "What kind of worker / person I am",
    hint: "Strengths, working style, values.",
  },
  {
    key: "target_titles",
    label: "Explicit target job titles",
    hint: "e.g. Senior Data Analyst, Product Manager",
  },
  {
    key: "constraints",
    label: "Constraints",
    hint: "Location, remote, salary floor, seniority.",
  },
] as const;

export default function PersonaPage() {
  const [vals, setVals] = useState<Persona>(EMPTY_PERSONA);
  const [status, setStatus] = useState("");

  useEffect(() => {
    setVals({ ...EMPTY_PERSONA, ...getPersona() });
  }, []);

  function save() {
    savePersona(vals);
    setStatus("Saved. Reused for every analysis.");
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Persona</h1>
        <p className="text-sm text-slate-500">
          All optional. Used as context during matching — but aspirations are never treated as
          experience.
        </p>
      </header>

      <div className="card space-y-4">
        {FIELDS.map((f) => (
          <div key={f.key}>
            <label className="label">{f.label}</label>
            <textarea
              className="input h-24"
              value={vals[f.key]}
              onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })}
              placeholder={f.hint}
            />
          </div>
        ))}
        <div className="flex items-center gap-3">
          <button className="btn-primary" onClick={save}>
            Save persona
          </button>
          {status && <span className="text-sm text-slate-600">{status}</span>}
        </div>
      </div>
    </div>
  );
}
