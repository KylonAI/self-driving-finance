import "server-only";

import { executeQuery, queryRows, type DbRow } from "@/lib/db";

/**
 * OFAC sanctions screening for UGC creator payouts.
 * Uses OFAC's downloadable files (the web search tool may not be called automatically): the SDN list
 * and the Consolidated (non-SDN) list, primary names and aliases. The local copy is refreshed when it is
 * more than 7 days old, before screening. A name is a possible match when its words equal or contain a
 * listed name's words (two words or more), or the two are very close in spelling (Jaro-Winkler >= 0.92
 * on the sorted words). Possible matches stop payment until a person checks them.
 */

const BASE = "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports";
const FILES: { list: "sdn" | "cons"; file: string; alias: boolean }[] = [
  { list: "sdn", file: "SDN.CSV", alias: false },
  { list: "sdn", file: "ALT.CSV", alias: true },
  { list: "cons", file: "CONS_PRIM.CSV", alias: false },
  { list: "cons", file: "CONS_ALT.CSV", alias: true },
];
const MAX_AGE_MS = 7 * 24 * 3600_000;
const STOP = new Set(["LTD", "LLC", "CO", "INC", "CORP", "CORPORATION", "COMPANY", "LIMITED", "THE", "OF", "AND", "SA", "GMBH", "BV", "PLC", "JSC", "OOO", "LLP", "AG", "SRL", "SPA", "PTE", "PTY"]);

export function normalizeName(raw: string): string {
  return raw.normalize("NFKD").replace(/[̀-ͯ]/g, "").toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ").split(" ").filter((t) => t && !STOP.has(t)).join(" ");
}

function parseCsvLine(line: string): string[] {
  const out: string[] = []; let cur = ""; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ",") { out.push(cur.trim()); cur = ""; }
    else cur += c;
  }
  out.push(cur.trim());
  return out;
}

type Entry = { list: string; ent: number; name: string; norm: string; kind: string | null };
let memo: { entries: (Entry & { tokens: string[]; sorted: string })[]; listDate: string | null; at: number } | null = null;

async function meta() {
  return (await queryRows<DbRow>("SELECT list_date, fetched_at, name_count FROM ofac_meta WHERE id = 1"))[0] ?? null;
}

/** Download the four files and replace the local copy. Returns the list date (OFAC Last-Modified). */
export async function refreshLists(): Promise<string | null> {
  const rows: Entry[] = [];
  let listDate: string | null = null;
  for (const f of FILES) {
    const res = await fetch(`${BASE}/${f.file}`, { signal: AbortSignal.timeout(60_000), cache: "no-store" });
    if (!res.ok) throw new Error(`OFAC ${f.file} ${res.status}`);
    if (f.file === "SDN.CSV") { const lm = res.headers.get("last-modified"); listDate = lm ? new Date(lm).toISOString() : null; }
    for (const line of (await res.text()).split(/\r?\n/)) {
      if (!line.trim()) continue;
      const c = parseCsvLine(line);
      const ent = Number(c[0]);
      const name = f.alias ? c[3] : c[1];
      if (!Number.isFinite(ent) || !name || name === "-0-") continue;
      const norm = normalizeName(name);
      if (norm) rows.push({ list: f.list, ent, name, norm, kind: f.alias ? (c[2] || "alias") : (c[2] && c[2] !== "-0-" ? c[2] : "entity") });
    }
  }
  if (rows.length < 10_000) throw new Error(`OFAC lists look incomplete (${rows.length} names)`);
  // Load into staging first, then swap in two quick statements, so screening never sees a half-loaded list.
  await executeQuery("DELETE FROM ofac_names_staging");
  for (let i = 0; i < rows.length; i += 1000) {
    const chunk = rows.slice(i, i + 1000);
    await executeQuery(
      `INSERT INTO ofac_names_staging (list, ent_num, name, norm, kind) VALUES ${chunk.map(() => "(?, ?, ?, ?, ?)").join(", ")}`,
      chunk.flatMap((r) => [r.list, r.ent, r.name, r.norm, r.kind]),
    );
  }
  await executeQuery("DELETE FROM ofac_names");
  await executeQuery("INSERT INTO ofac_names (list, ent_num, name, norm, kind) SELECT list, ent_num, name, norm, kind FROM ofac_names_staging");
  await executeQuery(
    "INSERT INTO ofac_meta (id, list_date, fetched_at, name_count) VALUES (1, ?, now(), ?) ON CONFLICT (id) DO UPDATE SET list_date = EXCLUDED.list_date, fetched_at = EXCLUDED.fetched_at, name_count = EXCLUDED.name_count",
    [listDate, rows.length],
  );
  memo = null;
  return listDate;
}

async function entries() {
  const m = await meta();
  if (!m || Date.now() - new Date(String(m.fetched_at)).getTime() > MAX_AGE_MS) await refreshLists();
  if (memo && Date.now() - memo.at < 3600_000) return memo;
  const rows = await queryRows<DbRow>("SELECT list, ent_num, name, norm, kind FROM ofac_names");
  const m2 = await meta();
  memo = {
    entries: rows.map((r) => {
      const tokens = String(r.norm).split(" ");
      return { list: String(r.list), ent: Number(r.ent_num), name: String(r.name), norm: String(r.norm), kind: r.kind ? String(r.kind) : null, tokens, sorted: [...tokens].sort().join(" ") };
    }),
    listDate: m2?.list_date ? new Date(String(m2.list_date)).toISOString() : null,
    at: Date.now(),
  };
  return memo;
}

function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const am = new Array(a.length).fill(false), bm = new Array(b.length).fill(false);
  let m = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - range); j < Math.min(b.length, i + range + 1); j++) {
      if (!bm[j] && a[i] === b[j]) { am[i] = bm[j] = true; m++; break; }
    }
  }
  if (!m) return 0;
  let t = 0, k = 0;
  for (let i = 0; i < a.length; i++) if (am[i]) { while (!bm[k]) k++; if (a[i] !== b[k]) t++; k++; }
  const jaro = (m / a.length + m / b.length + (m - t / 2) / m) / 3;
  let p = 0; while (p < 4 && a[p] === b[p]) p++;
  return jaro + p * 0.1 * (1 - jaro);
}

export type SanctionsMatch = { query: string; list: string; ent_num: number; name: string; score: number };
export type SanctionsResult = { status: "clear" | "possible_match"; listDate: string | null; checkedAt: string; matches: SanctionsMatch[] };

export async function screenNames(names: string[]): Promise<SanctionsResult> {
  const db = await entries();
  const matches: SanctionsMatch[] = [];
  for (const raw of [...new Set(names.map((n) => n.trim()).filter(Boolean))]) {
    const q = normalizeName(raw);
    if (!q) continue;
    const qt = q.split(" "); const qs = [...qt].sort().join(" "); const qset = new Set(qt);
    for (const e of db.entries) {
      let score = 0;
      if (e.norm === q || e.sorted === qs) score = 1;
      else if (qt.length >= 2 && e.tokens.length >= 2 && (e.tokens.every((t) => qset.has(t)) || qt.every((t) => e.tokens.includes(t)))) score = 0.97;
      else if (Math.abs(e.sorted.length - qs.length) <= 4 && e.sorted[0] === qs[0]) { const s = jaroWinkler(qs, e.sorted); if (s >= 0.92) score = s; }
      if (score) matches.push({ query: raw, list: e.list, ent_num: e.ent, name: e.name, score: Math.round(score * 1000) / 1000 });
    }
  }
  matches.sort((a, b) => b.score - a.score);
  return { status: matches.length ? "possible_match" : "clear", listDate: db.listDate, checkedAt: new Date().toISOString(), matches: matches.slice(0, 20) };
}
