// Survey (not a pass/fail test): at 390x844, for every visual, how far is it from the top of the picture to the bottom of its last control?
// Anything over ~700 px cannot show the picture and its controls on one screen. Prints a sorted table.
import { createRequire } from "module"; import { execSync } from "child_process";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.BASE || "http://localhost:8765/index.html";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); const p = await ctx.newPage();
await p.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); } catch (e) {} });
const routes = process.env.ROUTES ? process.env.ROUTES.split(",") : execSync("node tests/routes.mjs", { cwd: new URL("..", import.meta.url).pathname }).toString().trim().split("\n").filter((r) => /^#\/lesson\/[a-z0-9]+\/[a-z0-9-]+$/.test(r));
const out = new Map();
for (const rt of routes) { try { await p.goto(BASE + rt); await p.waitForTimeout(500);
  const n = await p.evaluate(() => document.querySelectorAll(".viz").length);
  for (let i = 0; i < n; i++) { await p.evaluate((i) => document.querySelectorAll(".viz")[i].scrollIntoView({ block: "start" }), i); await p.waitForTimeout(250);
    const r = await p.evaluate((i) => { const v = document.querySelectorAll(".viz")[i], st = v.querySelector(".stage") || v, S = st.getBoundingClientRect();
      const ctl = [...v.querySelectorAll("button,input,select,[role=slider],[role=radio],.chip")].filter((e) => !e.closest(".explain,.ex-more") && !e.closest("details:not([open]) > :not(summary)") && e.getBoundingClientRect().height > 8 && e.getBoundingClientRect().width > 8);
      const last = ctl.length ? Math.max(...ctl.map((e) => e.getBoundingClientRect().bottom)) : S.bottom;
      const lastEl = ctl.find((e) => e.getBoundingClientRect().bottom === last); return { last: lastEl ? lastEl.tagName + "." + String(lastEl.className).slice(0, 24) : "", cls: v.className.replace(/\b(viz|tall|square|capin|slfirst|wide-m)\b/g, "").trim() || "viz", span: Math.round(last - S.top), stage: Math.round(S.height), ctl: ctl.length, card: Math.round(v.getBoundingClientRect().height) }; }, i);
    const k = r.cls + " @" + rt; if (!out.has(k)) out.set(k, r); } } catch (e) {} }
const rows = [...out].sort((a, b) => b[1].span - a[1].span);
console.log("span = picture top to last control bottom (px); available ~700 on a 390x844 phone\n");
for (const [k, r] of rows) console.log(`${String(r.span).padStart(5)}  stage ${String(r.stage).padStart(4)}  controls ${String(r.ctl).padStart(2)}  ${r.span > 700 ? "TOO TALL" : "ok      "} [${r.last}]  ${k}`);
await b.close();
