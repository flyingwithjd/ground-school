// Practice-test history for the FAA-style knowledge test (#/ktest). Its own localStorage key, so ppg.v1 (progress) keeps its shape:
// sqs.ktest = { runs: [{ t, n, ok, score }] }. Earlier attempts were saved inside ppg.v1 (S().sims, title "FAA-style knowledge test");
// those are read too, so nothing taken before this change is lost.
import { S } from "./store.js?v=03ddd0b227";
const KEY = "sqs.ktest", TITLE = "FAA-style knowledge test";
function load() { try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && Array.isArray(o.runs)) return o.runs; } catch (e) {} return []; }
export function ktHistory() {   // oldest first, no duplicates
  const old = ((S() || {}).sims || []).filter((x) => x && x.title === TITLE).map((x) => ({ t: x.t, n: x.n, ok: x.ok, score: x.score }));
  const by = new Map(); [...old, ...load()].forEach((r) => { if (r && r.t) by.set(r.t, r); });
  return [...by.values()].sort((a, b) => a.t - b.t); }
export function ktRecord(r) { const runs = load(); runs.push({ t: Date.now(), n: r.total, ok: r.correct, score: r.score }); try { localStorage.setItem(KEY, JSON.stringify({ runs: runs.slice(-50) })); } catch (e) {} }
export const ktDay = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
