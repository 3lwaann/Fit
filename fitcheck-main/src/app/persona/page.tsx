"use client";

import { useEffect, useState } from "react";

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

type Key = (typeof FIELDS)[number]["key"];

export default function PersonaPage() {
  const [vals, setVals] = useState<Record<Key, string>>({
    roles_wanted: "",
    worker_type: "",
    target_titles: "",
    constraints: "",
  });
  const [status, setStatus] = useState("");

  useEffect(() => {
    fetch("/api/persona")
      .then((r) => r.json())
      .then((d) => {
        if (d.persona) {
          setVals({
            roles_wanted: d.persona.roles_wanted ?? "",
            worker_type: d.persona.worker_type ?? "",
            target_titles: d.persona.target_titles ?? "",
            constraints: d.persona.constraints ?? "",
          });
        }
      });
  }, []);

  async function save() {
    setStatus("Saving…");
    const res = await fetch("/api/persona", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(vals),
    });
    setStatus(res.ok ? "Saved. Reused for every analysis." : "Error saving.");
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
