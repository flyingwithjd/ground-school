// Study guide: maps the FAA source tags on every question and lesson ("PHAK Ch 7", "AFH 9", "AIM 4-3-6", "14 CFR 91.205",
// "C172S POH Sec 5") to a readable chapter title and an official FAA / eCFR link. Nothing here touches progress (ppg.v1).
import { STAGES, MODULES } from "../../data/course.js?v=879bf8be18";
import { LESSONS, QUESTIONS, TOPICS, lessonItems } from "../../data/index.js?v=879bf8be18";
import { blindList } from "./progress.js?v=879bf8be18";
import { get } from "./srs.js?v=879bf8be18";

const FAA = "https://www.faa.gov";
const PHAK_T = ["", "Introduction to Flying", "Aeronautical Decision-Making", "Aircraft Construction", "Principles of Flight", "Aerodynamics of Flight", "Flight Controls", "Aircraft Systems", "Flight Instruments", "Flight Manuals and Other Documents", "Weight and Balance", "Aircraft Performance", "Weather Theory", "Aviation Weather Services", "Airport Operations", "Airspace", "Navigation", "Aeromedical Factors"];
const PHAK_S = ["", "chapter-1-introduction-flying", "chapter-2-aeronautical-decision-making", "chapter-3-aircraft-construction", "chapter-4-principles-flight", "chapter-5-aerodynamics-flight", "chapter-6-flight-controls", "chapter-7-aircraft-systems", "chapter-8-flight-instruments", "chapter-9-flight-manuals-and-other-documents", "chapter-10-weight-and-balance", "chapter-11-aircraft-performance", "chapter-12-weather-theory", "chapter-13-aviation-weather-services", "chapter-14-airport-operations", "chapter-15-airspace", "chapter-16-navigation", "chapter-17-aeromedical-factors"];
const AFH_T = ["", "Introduction to Flight Training", "Ground Operations", "Basic Flight Maneuvers", "Energy Management: Mastering Altitude and Airspeed Control", "Maintaining Aircraft Control: Upset Prevention and Recovery Training", "Takeoffs and Departure Climbs", "Ground Reference Maneuvers", "Airport Traffic Patterns", "Approaches and Landings", "Performance Maneuvers", "Night Operations", "Transition to Complex Airplanes", "Transition to Multiengine Airplanes", "Transition to Tailwheel Airplanes", "Transition to Turbopropeller-Powered Airplanes", "Transition to Jet-Powered Airplanes", "Transition to Light Sport Airplanes (LSA)", "Emergency Procedures"];
const AIM_T = ["", "Air Navigation", "Aeronautical Lighting and Other Airport Visual Aids", "Airspace", "Air Traffic Control", "Air Traffic Procedures", "Emergency Procedures", "Safety of Flight", "Medical Facts for Pilots"];
const POH_T = { 1: "General", 2: "Limitations", 3: "Emergency Procedures", 4: "Normal Procedures", 5: "Performance", 6: "Weight and Balance", 7: "Systems Description", 8: "Handling and Service" };
export const BOOKS = { PHAK: "Pilot's Handbook of Aeronautical Knowledge", AFH: "Airplane Flying Handbook", AWH: "Aviation Weather Handbook", AIM: "Aeronautical Information Manual", CFR: "14 CFR (eCFR)", ACS: "Private Pilot ACS", POH: "Your airplane's POH" };
const ORDER = ["PHAK", "AFH", "AWH", "AIM", "CFR", "ACS", "POH"];
const afhUrl = (n) => `${FAA}/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/airplane_handbook/${String(n + 1).padStart(2, "0")}_afh_ch${n}.pdf`;

// One source tag -> a list of entries { id, book, ord, chapter, title, url }. Unknown tags (NTSB, AC, Glossary...) give nothing.
export function parseSrc(str) {
  const out = [], s = String(str || "");
  const nums = (t) => (t.match(/\d+/g) || []).map(Number);
  for (const m of s.matchAll(/\b(PHAK|AFH)\s*(?:Ch\.?\s*)?(\d+(?:\s*(?:,|&|and)\s*\d+)*)/g))
    for (const n of nums(m[2])) { const T = m[1] === "PHAK" ? PHAK_T : AFH_T; if (n < 1 || n >= T.length) continue;
      out.push({ id: m[1].toLowerCase() + n, book: m[1], ord: n, chapter: `${m[1]} Ch ${n}`, title: T[n], url: m[1] === "PHAK" ? `${FAA}/regulationspolicies/handbooksmanuals/aviation/phak/${PHAK_S[n]}` : afhUrl(n) }); }
  for (const m of s.matchAll(/\bAWH\s*(?:Ch\.?\s*)?(\d+)/g)) out.push({ id: "awh" + m[1], book: "AWH", ord: +m[1], chapter: `AWH Ch ${m[1]}`, title: "Aviation Weather Handbook", url: `${FAA}/sites/faa.gov/files/FAA-H-8083-28B.pdf` });
  for (const m of s.matchAll(/\bAIM\s*(\d)-(\d+)/g)) { const c = +m[1], sc = +m[2]; if (c < 1 || c > 8) continue;
    out.push({ id: `aim${c}-${sc}`, book: "AIM", ord: c * 100 + sc, chapter: `AIM ${c}-${sc}`, title: `Chapter ${c}, ${AIM_T[c]} · Section ${sc}`, url: `${FAA}/air_traffic/publications/atpubs/aim_html/chap${c}_section_${sc}.html` }); }
  const cfr = s.match(/14 CFR\s*([^·;]*)/); if (cfr) for (const m of cfr[1].matchAll(/\b(\d{1,3})\.(\d{1,4})\b/g)) out.push({ id: `cfr${m[1]}.${m[2]}`, book: "CFR", ord: +m[1] * 10000 + +m[2], chapter: `14 CFR ${m[1]}.${m[2]}`, title: "Federal Aviation Regulations", url: `https://www.ecfr.gov/current/title-14/section-${m[1]}.${m[2]}` });
  if (/\bACS\b|FAA-S-ACS/.test(s)) out.push({ id: "acs", book: "ACS", ord: 0, chapter: "Private Pilot ACS", title: "Airman Certification Standards (FAA-S-ACS-6C)", url: `${FAA}/training_testing/testing/acs/private_airplane_acs_6.pdf` });
  const poh = s.match(/POH\s*(?:Sec\.?\s*)?(\d+(?:\s*(?:,|&|and)\s*\d+)*)/); if (poh || /POH/.test(s)) out.push({ id: "poh", book: "POH", ord: 0, chapter: "Your airplane's POH", title: "Check the sections your airplane's POH covers", url: null, secs: poh ? nums(poh[1]) : [] });
  return out;
}
const lessonLabel = (lid) => (LESSONS[lid] && LESSONS[lid].code) || lid;
// Merge entries into a map: id -> { ...entry, weakCount, count, lessons:Set, sampleTopics:Set, secs:Set }
function add(map, e, lid, weak, topic) {
  let r = map.get(e.id); if (!r) { r = { ...e, weakCount: 0, count: 0, lessons: new Set(), sampleTopics: new Set(), secs: new Set() }; map.set(e.id, r); }
  r.count++; if (weak) r.weakCount++; if (lid) r.lessons.add(lessonLabel(lid)); if (topic) r.sampleTopics.add(topic); (e.secs || []).forEach((n) => r.secs.add(n)); }
const fin = (r) => ({ id: r.id, book: r.book, ord: r.ord, chapter: r.chapter, title: r.title, url: r.url, count: r.count, weakCount: r.weakCount, lessons: [...r.lessons], sampleTopics: [...r.sampleTopics].slice(0, 3), secs: [...r.secs].sort((a, b) => a - b) });
const cmp = (a, b) => ORDER.indexOf(a.book) - ORDER.indexOf(b.book) || a.ord - b.ord;
const pohTitle = (r) => (r.secs.length ? "Sections " + r.secs.map((n) => (POH_T[n] ? `${n} (${POH_T[n]})` : n)).join(", ") : "Look up the matching section");

// The student's weak questions (the Blind Spots pool plus answers last given as a guess or "fairly sure"), grouped by the
// FAA chapter that teaches them, most weak questions first.
export function recommendedReading() {
  const map = new Map(); const ids = new Set(blindList());
  for (const id of Object.keys(QUESTIONS)) { if (ids.has(id)) continue; const it = get(id); const l = it && it.h && it.h[it.h.length - 1]; if (l && l.ok && (l.c === "guess" || l.c === "unsure")) ids.add(id); }
  for (const id of ids) { const q = QUESTIONS[id]; if (!q) continue; for (const e of parseSrc(q.src)) add(map, e, q.lesson, true, TOPICS[q.t] && TOPICS[q.t].title); }
  return [...map.values()].map((r) => { const o = fin(r); if (o.book === "POH") o.title = pohTitle(r); return o; }).sort((a, b) => b.weakCount - a.weakCount || cmp(a, b));
}
function tally(lids, { weak = false } = {}) { const map = new Map();
  for (const lid of lids) { const L = LESSONS[lid]; if (!L) continue;
    for (const id of lessonItems(lid, { deep: false })) { const q = QUESTIONS[id]; if (q) for (const e of parseSrc(q.src)) add(map, e, lid, false); }
    for (const r of L.refs || []) for (const e of parseSrc(r)) add(map, e, lid, false); }
  return map; }
const named = (r) => { const o = fin(r); if (o.book === "POH") o.title = pohTitle(r); return o; };
// The 2-4 main FAA sources behind one lesson (handbook chapters first), plus the POH when it applies.
const LR = {};
export function lessonReading(lid) { if (LR[lid]) return LR[lid];
  const all = [...tally([lid]).values()].map(named); const poh = all.find((r) => r.book === "POH");
  const main = all.filter((r) => ["PHAK", "AFH", "AWH", "AIM", "CFR"].includes(r.book)).sort((a, b) => b.count - a.count || cmp(a, b)).slice(0, 4).sort(cmp);
  return (LR[lid] = { main, poh: poh || null });
}
// Reading list for a whole stage: every unit taught in it (including module units), most-used sources first, in book order.
export function stageReading(stage) { const lids = [...stage.ground, ...stage.flight].flatMap((id) => [id, ...((LESSONS[id] && LESSONS[id].includes) || [])]);
  MODULES.forEach((m) => { if (stage.ground.includes(m.partOf)) lids.push(...m.units); });
  const all = [...tally([...new Set(lids)]).values()].map(named);
  return all.filter((r) => r.book !== "ACS" && r.book !== "POH").sort((a, b) => b.count - a.count).slice(0, 12).sort(cmp); }
export { STAGES };
