// Text inside visuals must not be selectable (iPad long-press must not highlight or show Copy/Look Up).
// Lesson prose outside those containers stays selectable. Touch-scroll is covered by tests/touch-scroll.mjs.
import { createRequire } from "module";
const { chromium } = createRequire("/workspace/pgs-build/")("playwright-core");
const BASE = process.env.BASE || "http://localhost:8765/index.html";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ctx = await b.newContext({ viewport: { width: 744, height: 1133 }, deviceScaleFactor: 2, hasTouch: true });
const p = await ctx.newPage();
await p.addInitScript(() => { try { localStorage.setItem("sqs.access", "1"); } catch {} });
let bad = 0;
const ok = (c, m) => { console.log((c ? "   ok   " : "   FAIL ") + m); if (!c) bad++; };

const PAGES = [
  { hash: "#/lesson/gl2/primary", wait: ".pf-lab", note: "Hands off / primary controls" },
  { hash: "#/lesson/fl2/att", wait: ".pf-lab", note: "Attitude flying (same visual)" },
  { hash: "#/lesson/gl1/poh", wait: ".viz.px", note: "POH Find-it" },
  { hash: "#/lesson/gl1/ground", wait: ".viz", note: "Start and taxi flow" },
  { hash: "#/procedures/climb", wait: ".viz", note: "Climb procedure" },
  { hash: "#/figures/21", wait: ".figv", note: "FAA figure viewer" },
  { hash: "#/", wait: ".hero172", note: "Home 3D hero" }
];

function inspect() {
  const hosts = ".viz, .figv, .hero172";
  const none = (v) => v === "none";
  const transparent = (v) => !v || v === "transparent" || v === "rgba(0, 0, 0, 0)" || v === "rgba(0,0,0,0)";
  const info = (el) => {
    const s = getComputedStyle(el);
    const evSel = new Event("selectstart", { bubbles: true, cancelable: true });
    const evCtx = new Event("contextmenu", { bubbles: true, cancelable: true });
    el.dispatchEvent(evSel);
    el.dispatchEvent(evCtx);
    return {
      tag: el.tagName.toLowerCase(),
      cls: (el.className && String(el.className).baseVal != null && typeof el.className !== "string") ? String(el.className.baseVal || el.getAttribute("class") || "") : String(el.className || ""),
      userSelect: s.userSelect,
      webkitUserSelect: s.webkitUserSelect,
      webkitTouchCallout: s.webkitTouchCallout,
      tap: s.webkitTapHighlightColor,
      blockedSelect: evSel.defaultPrevented,
      blockedMenu: evCtx.defaultPrevented
    };
  };
  const hostsFound = [...document.querySelectorAll(hosts)];
  const insides = [];
  for (const h of hostsFound) {
    insides.push(h);
    const extras = h.querySelectorAll(".stage, .pf-lab, .tf-title, .caption, .figv-cap, figcaption, text, span, p, button, svg");
    let n = 0;
    for (const el of extras) {
      insides.push(el);
      if (++n >= 12) break;
    }
  }
  const prose = [...document.querySelectorAll("main p, main li")].filter((el) => !el.closest(hosts) && (el.textContent || "").trim().length > 20).slice(0, 4);
  return {
    hosts: hostsFound.length,
    inside: insides.map(info),
    prose: prose.map(info)
  };
}

for (const page of PAGES) {
  await p.goto(BASE + page.hash, { waitUntil: "domcontentloaded", timeout: 30000 });
  try {
    await p.waitForSelector(page.wait, { timeout: 12000 });
  } catch (e) {
    ok(false, page.hash + " (" + page.note + "): missing " + page.wait);
    continue;
  }
  await p.waitForTimeout(200);
  const r = await p.evaluate(inspect);
  ok(r.hosts > 0, page.hash + " has " + r.hosts + " visual container(s) (" + page.note + ")");
  const badInside = r.inside.filter((x) => x.userSelect !== "none" || (x.webkitUserSelect && x.webkitUserSelect !== "none"));
  ok(badInside.length === 0, page.hash + ": user-select is none on " + r.inside.length + " visual nodes" + (badInside.length ? " — failed: " + JSON.stringify(badInside.slice(0, 3)) : ""));
  const calloutBad = r.inside.filter((x) => x.webkitTouchCallout && x.webkitTouchCallout !== "none" && x.webkitTouchCallout !== "default");
  // Chrome may report an empty string; if the engine exposes the property, it must be none.
  const exposed = r.inside.filter((x) => x.webkitTouchCallout && x.webkitTouchCallout !== "default");
  if (exposed.length) ok(calloutBad.length === 0, page.hash + ": -webkit-touch-callout is none where exposed");
  const notBlocked = r.inside.filter((x) => !x.blockedSelect || !x.blockedMenu);
  ok(notBlocked.length === 0, page.hash + ": selectstart and contextmenu are prevented inside visuals" + (notBlocked.length ? " — failed: " + JSON.stringify(notBlocked.slice(0, 2)) : ""));

  if (page.hash.includes("gl2/primary") || page.hash.includes("fl2/att")) {
    const labs = await p.evaluate(() => {
      const hosts = ".viz, .figv, .hero172";
      return [...document.querySelectorAll(".pf-lab, .tf-title")].map((el) => {
        const s = getComputedStyle(el);
        return { text: (el.textContent || "").trim(), userSelect: s.userSelect, inViz: !!el.closest(hosts) };
      });
    });
    ok(labs.length >= 2, page.hash + " has yoke/rudder labels (found " + labs.length + ")");
    ok(labs.every((l) => l.inViz && l.userSelect === "none"), page.hash + " yoke, rudder, and title labels are unselectable");
  }

  if (r.prose.length) {
    const locked = r.prose.filter((x) => x.userSelect === "none" || x.webkitUserSelect === "none");
    ok(locked.length === 0, page.hash + ": lesson prose stays selectable (" + r.prose.length + " nodes, user-select=" + r.prose[0].userSelect + ")");
    const blockedProse = r.prose.filter((x) => x.blockedSelect || x.blockedMenu);
    ok(blockedProse.length === 0, page.hash + ": selectstart/contextmenu still work on lesson prose");
  } else {
    // Tools pages such as procedures are mostly the trainer; prose is already checked on the lesson routes.
    console.log("   skip  " + page.hash + ": no outside prose on this page");
  }
}

await b.close();
if (bad) { console.log("\n" + bad + " check(s) failed"); process.exit(1); }
console.log("\nall good");
