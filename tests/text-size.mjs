// Text-size audit: at 390x844 (and 744x1133 with W744=1) the smallest rendered text inside each visual.
// SVG text: computed font-size x screen scale. HTML: computed size. Flags < 11 px. Not pass/fail unless STRICT=1.
// ROUTES=a,b limits; WRITE=1 updates TEXTSIZE_PROGRESS.md (keeps ticks). Run detached for the full set (~10-15 min).
import { createRequire } from "module"; import { execSync } from "child_process"; import fs from "fs";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.BASE || "http://localhost:8765/index.html", MIN = 11, root = new URL("..", import.meta.url).pathname;
const routes = process.env.ROUTES ? process.env.ROUTES.split(",") : execSync("node tests/routes.mjs", { cwd: root }).toString().trim().split("\n").filter((r) => /^#\/lesson\//.test(r));
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const measure = () => [...document.querySelectorAll(".viz")].map((v) => {
  const dv = v.closest("[data-viz]") || v.querySelector("[data-viz]"); const sig = (dv ? dv.dataset.viz + " " : "") + v.className.replace(/\b(viz|capin|pfit|xtall|slfirst|px|full|on|show)\b/g, "").trim().replace(/\s+/g, " ") || "viz";  const items = [];
  const hidden = (e) => e.closest(".explain,.ex-more,.caption") || e.closest("details:not([open]) > :not(summary)");
  const zoomy = !!v.querySelector(".zoom-back");   // tap-to-zoom visuals: the full view is an overview, text is judged when zoomed in
  if (!zoomy) v.querySelectorAll("svg text, svg tspan").forEach((t) => { if (t.tagName === "tspan" || hidden(t) || !t.textContent.trim()) return; const svg = t.ownerSVGElement, m = t.getScreenCTM && t.getScreenCTM(); if (!m) return;
    const r = t.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return; const cs = getComputedStyle(t); if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) return;
    items.push({ px: +(parseFloat(cs.fontSize) * Math.hypot(m.a, m.b)).toFixed(1), t: t.textContent.trim().slice(0, 24), k: "svg" }); });
  const walker = document.createTreeWalker(v, NodeFilter.SHOW_TEXT); let n;
  while ((n = walker.nextNode())) { const e = n.parentElement; if (!n.nodeValue.trim() || e.closest("svg") || hidden(e) || e.closest("script,style")) continue; const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue; const cs = getComputedStyle(e); if (cs.visibility === "hidden" || +cs.opacity === 0) continue;
    items.push({ px: parseFloat(cs.fontSize), t: n.nodeValue.trim().slice(0, 24), k: "html" + (e.closest(".corner,.label,.ctrl-lab,.slider label") ? "-label" : "") }); }
  items.sort((a, c) => a.px - c.px); return { sig, min: items[0] || null, small: items.filter((i) => i.px < 11).length, worst: items.slice(0, 3) }; });
async function run(W, H) { const p = await (await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true })).newPage(); await p.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); } catch (e) {} });
  const out = new Map();
  for (const rt of routes) { try { await p.goto(BASE + rt); await p.waitForTimeout(500); const n = await p.evaluate(() => document.querySelectorAll(".viz").length);
    for (let i = 0; i < n; i++) { await p.evaluate((i) => document.querySelectorAll(".viz")[i].scrollIntoView({ block: "start" }), i); await p.waitForTimeout(300);
      const r = (await p.evaluate(measure))[i]; if (!r) continue; const k = r.sig; const o = out.get(k); if (!o || (r.min && (!o.min || r.min.px < o.min.px))) out.set(k, { ...r, route: rt }); } } catch (e) {} }
  await p.context().close(); return out; }
const res = { 390: await run(390, 844) }; if (process.env.W744) res[744] = await run(744, 1133);
await b.close();
const lines = []; const rows = [...res[390]].filter(([, r]) => r.min).sort((a, c) => a[1].min.px - c[1].min.px);
for (const [k, r] of rows) { const flag = r.min.px < MIN; const w = res[744] && res[744].get(k); const w7 = w && w.min && w.min.px < MIN;
  console.log(`${String(r.min.px).padStart(5)}  ${flag ? "SMALL" : "ok   "}  ${k.padEnd(22)} n<11:${String(r.small).padStart(3)}  "${r.min.t}" [${r.min.k}] ${r.route}${w7 ? `  | 744: ${w.min.px}` : ""}`);
  if (flag || w7) lines.push([k, r, w7 ? w.min.px : null]); }
console.log(`\n${lines.length} of ${rows.length} visual types flagged (< ${MIN}px)`);
if (process.env.WRITE) { const f = root + "TEXTSIZE_PROGRESS.md", old = fs.existsSync(f) ? fs.readFileSync(f, "utf8") : ""; const done = new Set([...old.matchAll(/- \[x\] (\S+)/g)].map((m) => m[1]));
  const body = lines.map(([k, r, w7]) => `- [${done.has(k.replace(/\s/g, "_")) ? "x" : " "}] ${k.replace(/\s/g, "_")}  min ${r.min.px}px "${r.min.t}" (${r.min.k}, ${r.small} items <11) ${r.route}${w7 ? `  744:${w7}px` : ""}`).join("\n");
  fs.writeFileSync(f, `# Text-size audit (t95u): rendered text < ${MIN}px at 390x844. Run: WRITE=1 node tests/text-size.mjs (detached; ~10 min). Fix on phones (<=600px) only; iPad/desktop must not get worse.\nResume: first unchecked item. WIP-commit per visual. Every 3-5: text-size, phonefit, touch-scroll, simplify, validate, then deploy.\n\n${body}\n\n## Log\n`); }
if (process.env.STRICT && lines.length) process.exit(1);
