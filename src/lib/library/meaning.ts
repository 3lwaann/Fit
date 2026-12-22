// Our own small language model. It knows which phrases mean nearly the same thing in job posts and CVs:
// "Matched bank statements to the ledger" answers "Perform bank reconciliations", with no shared word.
// 14,000 words, 96 numbers each, 4 bits per number: one 0.8 MB file that runs in the browser, with no AI
// call and nothing sent anywhere. scripts/meaning explains how it was trained and how well it does.

const FILE = "/meaning-v1.bin";

interface Encoded {
  /** The whole text as one direction. */
  all: Float32Array | null;
  /** Each word that carries meaning: its direction and how much it matters. */
  words: { dir: Float32Array; size: number }[];
  /** Words the model has never seen, like a product name. Only the same word answers them. */
  odd: Set<string>;
}

export interface Meaning {
  /** How close two texts are in meaning. About 0.1 for unrelated, over 0.4 for nearly the same thing. */
  similar: (want: string, have: string) => number;
  /** 0 to 1: how likely it is that `have` answers `want`. */
  answers: (want: string, have: string) => number;
  size: number;
}

const QUIET = new Set("a an the of to in on for with and or by at from as is are be was were every each".split(" "));

export function parseMeaning(buf: ArrayBuffer): Meaning {
  const view = new DataView(buf);
  if (new TextDecoder().decode(new Uint8Array(buf, 0, 4)) !== "JTM1") throw new Error("Not a meaning file");
  const n = view.getUint32(4, true);
  const dim = view.getUint32(8, true);
  const len = view.getUint32(12, true);
  const top = view.getFloat32(16, true);
  const words = new Map(new TextDecoder().decode(new Uint8Array(buf, 20, len)).trimEnd().split("\n").map((w, i) => [w, i]));
  const scales = new Uint8Array(buf, 20 + len, n);
  const data = new Uint8Array(buf, 20 + len + n, (n * dim) / 2);

  const row = (i: number): Float32Array => {
    const out = new Float32Array(dim);
    const scale = ((scales[i] / 255) ** 2 * top) / 7;
    for (let k = 0; k < dim; k += 2) {
      const b = data[(i * dim + k) >> 1];
      out[k] = ((b >> 4) - 8) * scale;
      out[k + 1] = ((b & 15) - 8) * scale;
    }
    return out;
  };
  // An unknown form of a known word still counts: "reconcilers" → "reconciler" → "reconcile".
  const lookup = (w: string): number | undefined => {
    const hit = words.get(w);
    if (hit !== undefined || w.length < 5) return hit;
    for (const [end, put] of [["s", ""], ["es", ""], ["d", ""], ["ed", ""], ["ing", ""], ["ing", "e"], ["ies", "y"]] as const) {
      if (!w.endsWith(end)) continue;
      const i = words.get(w.slice(0, -end.length) + put);
      if (i !== undefined) return i;
    }
  };

  const memo = new Map<string, Encoded>();
  const encode = (text: string): Encoded => {
    const known = memo.get(text);
    if (known) return known;
    const all = new Float32Array(dim);
    const list: Encoded["words"] = [];
    const odd = new Set<string>();
    for (const w of text.toLowerCase().match(/[a-z][a-z0-9+#]*/g) ?? []) {
      const i = lookup(w);
      if (i === undefined) {
        if (w.length > 2) odd.add(w.replace(/s$/, ""));
        continue;
      }
      const dir = row(i);
      let size = 0;
      for (let k = 0; k < dim; k++) {
        all[k] += dir[k];
        size += dir[k] * dir[k];
      }
      size = Math.sqrt(size);
      if (!size || QUIET.has(w)) continue;
      for (let k = 0; k < dim; k++) dir[k] /= size;
      list.push({ dir, size });
    }
    const size = Math.hypot(...all);
    const out: Encoded = { all: size ? all.map((x) => x / size) : null, words: list, odd };
    if (memo.size > 3000) memo.clear();
    memo.set(text, out);
    return out;
  };
  const dot = (a: Float32Array, b: Float32Array) => {
    let s = 0;
    for (let k = 0; k < dim; k++) s += a[k] * b[k];
    return s;
  };

  const similar = (want: string, have: string): number => {
    const a = encode(want);
    const b = encode(have);
    if (!a.all || !b.all || !b.words.length) return 0;
    // Does each word that was asked for have a close one in the line?
    let got = 0;
    let of = 0;
    for (const w of a.words) {
      let best = 0;
      for (const h of b.words) best = Math.max(best, dot(w.dir, h.dir));
      got += w.size * best;
      of += w.size;
    }
    const usual = a.words.length ? of / a.words.length : 1;
    let same = 0;
    a.odd.forEach((w) => {
      of += usual * 1.5;
      if (b.odd.has(w)) (got += usual * 1.5), same++;
    });
    const whole = a.odd.size ? (a.words.length + same * 1.5) / (a.words.length + a.odd.size * 1.5) : 1;
    return (dot(a.all, b.all) * whole + (of ? got / of : 0)) / 2;
  };
  return { similar, answers: (want, have) => 1 / (1 + Math.exp(-SLOPE * (similar(want, have) - MIDDLE))), size: n };
}

/** Fitted on hand-written pairs of requests and CV lines: at MIDDLE a line is as likely to answer as not. */
export const MIDDLE = 0.33;
export const SLOPE = 16;

let loading: Promise<Meaning | null> | null = null;
/** Loads the model once per visit. Gives null when it can't be loaded: tailoring still works without it. */
export function loadMeaning(): Promise<Meaning | null> {
  loading ??= fetch(FILE)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then(parseMeaning)
    .catch(() => {
      loading = null;
      return null;
    });
  return loading;
}
