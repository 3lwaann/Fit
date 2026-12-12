"use client";

import { useEffect, useState } from "react";

// Frequency of use: remember the choices people make often (filters, sort, range)
// so the page opens the way they last left it.
export function usePersistent<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void] {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) setValue(JSON.parse(raw) as T);
    } catch {
      /* ignore bad or blocked storage */
    }
  }, [key]);
  const set = (v: T | ((p: T) => T)) =>
    setValue((prev) => {
      const next = typeof v === "function" ? (v as (p: T) => T)(prev) : v;
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  return [value, set];
}
