// json-budget: shrink big JSON (or text) so it fits a token budget, keeping its shape.
// Built for tool results that would otherwise blow up an LLM's context window. Zero dependencies.

const defaultCount = (s) => Math.ceil(s.length / 4); // ~4 characters per token; pass your own tokenizer via { count }

// Limits from generous to strict; the first one whose output fits the budget wins.
const PROFILES = [
  { items: 100, str: 4000, keys: 60, depth: 12 }, { items: 40, str: 1500, keys: 40, depth: 8 },
  { items: 20, str: 600, keys: 30, depth: 6 }, { items: 10, str: 300, keys: 20, depth: 5 },
  { items: 6, str: 150, keys: 14, depth: 4 }, { items: 4, str: 80, keys: 10, depth: 3 },
  { items: 2, str: 40, keys: 6, depth: 3 }, { items: 2, str: 20, keys: 4, depth: 2 }, { items: 1, str: 12, keys: 3, depth: 1 },
];

function cutString(s, max) {
  if (s.length <= max) return s;
  const head = Math.ceil(max * 0.7), tail = max - head;
  return `${s.slice(0, head)}…[${s.length - max} chars cut]…${tail > 0 ? s.slice(s.length - tail) : ''}`;
}

function shrinkValue(v, p, depth) {
  if (typeof v === 'string') return cutString(v, p.str);
  if (v === null || typeof v !== 'object') return v;
  if (depth >= p.depth) return Array.isArray(v) ? `[…${v.length} items]` : `{…${Object.keys(v).length} keys}`;
  if (Array.isArray(v)) {
    if (v.length <= p.items) return v.map(x => shrinkValue(x, p, depth + 1));
    const head = Math.ceil(p.items * 0.6), tail = p.items - head;
    return [...v.slice(0, head).map(x => shrinkValue(x, p, depth + 1)), `…${v.length - p.items} more items…`, ...v.slice(v.length - tail).map(x => shrinkValue(x, p, depth + 1))];
  }
  const keys = Object.keys(v), out = {};
  for (const k of keys.slice(0, p.keys)) out[k] = shrinkValue(v[k], p, depth + 1);
  if (keys.length > p.keys) out['…'] = `${keys.length - p.keys} more keys`;
  return out;
}

/**
 * Shrink any JSON-able value to at most `tokens` tokens when serialised.
 * Arrays keep their first and last items with a "…N more items…" marker, long strings keep their start and end,
 * objects keep the first keys, and deep levels collapse to "{…N keys}".
 * Returns { value, text, tokens, truncated, original }.
 */
export function shrinkJson(value, { tokens = 1000, count = defaultCount, indent = 0 } = {}) {
  const ser = (v) => JSON.stringify(v, null, indent) ?? 'null';
  const full = ser(value), original = count(full);
  if (original <= tokens) return { value, text: full, tokens: original, truncated: false, original };
  for (const p of PROFILES) {
    const v = shrinkValue(value, p, 0), text = ser(v), n = count(text);
    if (n <= tokens) return { value: v, text, tokens: n, truncated: true, original };
  }
  const text = cutString(full, Math.max(10, tokens * 4 - 40)); // last resort: plain text cut
  return { value: text, text: JSON.stringify(text), tokens: count(text), truncated: true, original };
}

/** Shrink plain text: keep the start and the end, mark what was cut. */
export function shrinkText(text, { tokens = 1000, count = defaultCount } = {}) {
  const original = count(text);
  if (original <= tokens) return { text, tokens: original, truncated: false, original };
  let max = Math.max(10, tokens * 4), out = cutString(text, max);
  while (count(out) > tokens && max > 10) { max = Math.floor(max * 0.9); out = cutString(text, max); }
  return { text: out, tokens: count(out), truncated: true, original };
}

/** Shrink whatever a tool returned: objects and arrays as JSON, strings that contain JSON as JSON, other strings as text. Always returns a string. */
export function shrinkToolResult(result, opts = {}) {
  let v = result;
  if (typeof v === 'string') { try { const p = JSON.parse(v); if (p && typeof p === 'object') v = p; } catch { /* plain text */ } }
  if (typeof v === 'string') { const r = shrinkText(v, opts); return { ...r, text: r.text }; }
  return shrinkJson(v, opts);
}

/** Shrink several results so that together they fit one budget (each gets an equal share, unused room goes to the biggest). */
export function shrinkMany(results, { tokens = 4000, count = defaultCount } = {}) {
  const sizes = results.map(r => count(typeof r === 'string' ? r : JSON.stringify(r) ?? ''));
  const alloc = sizes.map(() => 0); let left = tokens, open = sizes.map((_, i) => i);
  while (open.length && left > 0) {
    const share = Math.floor(left / open.length), next = [];
    for (const i of open) { const need = sizes[i] - alloc[i]; if (need <= share) { alloc[i] += need; left -= need; } else next.push(i); }
    if (next.length === open.length) { for (const i of next) alloc[i] += share; left -= share * next.length; break; }
    open = next;
  }
  return results.map((r, i) => shrinkToolResult(r, { tokens: Math.max(20, alloc[i]), count }));
}
