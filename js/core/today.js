// Today's 5 and the scenario of the day (reachable from Tools). Its own localStorage key, so ppg.v1 (progress) is never touched:
// sqs.today = { days: { "YYYY-MM-DD": answered }, sod: { "YYYY-MM-DD": 1 } }. sod marks the days the scenario of the day was finished.
// (An older study plan, goal and streak setting saved here is no longer used; it is left alone and ignored.)
const KEY = "sqs.today", GOAL = 5;
let st = load();
function load() { try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && typeof o === "object") return { days: {}, ...o }; } catch (e) {} return { days: {} }; }
function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const T5 = {
  GOAL,
  count(d = new Date()) { return st.days[dayKey(d)] || 0; },
  done(d = new Date()) { return this.count(d) >= GOAL; },
  answered() { const k = dayKey(); st.days[k] = (st.days[k] || 0) + 1;
    const ks = Object.keys(st.days).sort(); if (ks.length > 400) ks.slice(0, ks.length - 400).forEach((x) => delete st.days[x]); save(); },
  sodDone(d = new Date()) { return !!(st.sod && st.sod[dayKey(d)]); },
  sodMark() { st.sod = st.sod || {}; st.sod[dayKey()] = 1; const ks = Object.keys(st.sod).sort(); if (ks.length > 60) ks.slice(0, ks.length - 60).forEach((x) => delete st.sod[x]); save(); },
};
