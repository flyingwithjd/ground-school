// Radio Trainer v8 browser test: hub, scripted non-towered pattern (touch-and-go, then full stop),
// towered arrival, frame checks (animates at <=30 fps in a mission, 0 frames at the hub and debrief), heading-follows-travel probe, console errors, min font size at 390 px, screenshots.
// Usage: node tests/radio-v7.mjs [ipad|iphone] [--shots]
import { createRequire } from "module";
import fs from "fs";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const dev = process.argv[2] === "iphone" ? { w: 390, h: 844, tag: "iphone" } : { w: 744, h: 1133, tag: "ipad" };
const SHOTS = process.argv.includes("--shots");
const OUT = "/tmp/sqs-shots/radio-v8";
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"/usr/bin/google-chrome"), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext({ viewport: { width: dev.w, height: dev.h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const pg = await ctx.newPage();
await pg.addInitScript(() => {
  localStorage.setItem("sqs.access", "1");
  localStorage.setItem("sqs.radio.v1", JSON.stringify({ tail: "N172SP", type: "Skyhawk", realism: "guided", inputMode: "type", voice: "auto", missions: { "keul-dep": { done: true, bestScore: 90 } } }));
  // Fast fake TTS so the flow doesn't wait on real speech; counts utterances.
  window.__spoken = [];
  const ss = window.speechSynthesis;
  ss.speak = (u) => { window.__spoken.push(u.text); setTimeout(() => { u.onstart && u.onstart(); setTimeout(() => u.onend && u.onend(), 120); }, 5); };
});
let bad = 0;
const ok = (c, m) => { console.log((c ? "   ok   " : "   FAIL ") + m); if (!c) bad++; };
const errs = [];
pg.on("pageerror", (e) => {console.error(e);errs.push(e.message)});
pg.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
const shot = async (name) => { if (SHOTS) await pg.screenshot({ path: `${OUT}/${name}_${dev.tag}.png` }); };

async function minFont() {
  return pg.evaluate(() => {
    let min = 99, where = "";
    for (const el of document.querySelectorAll("body *")) {
      if (!el.childNodes.length || el.closest("[hidden]")) continue;
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
      if (!hasText) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      let fs = parseFloat(cs.fontSize);
      if (el.closest("svg")) { const svg = el.closest("svg"); const vb = svg.viewBox.baseVal; if (vb && vb.width) fs = fs * (svg.getBoundingClientRect().width / vb.width); }
      if (fs < min) { min = fs; where = (el.className?.baseVal ?? el.className) + " '" + el.textContent.trim().slice(0, 30) + "'"; }
    }
    return { min: +min.toFixed(2), where };
  });
}

await pg.goto("http://127.0.0.1:8765/radio/");
await pg.waitForSelector("[data-mission]");
ok((await pg.locator("[data-landing]").count()) === 0, "no Full Stop / Touch-and-Go selector on the hub");
const hubText = await pg.evaluate(() => document.body.innerText);
ok(!/boise|caldwell|silverhawk|kboi|keul|jackson jet/i.test(hubText), "hub has no real airport names");
ok(/Squawk Field \(KSQF\)/i.test(hubText) && /Squawk Regional \(KSQR\)/i.test(hubText), "hub groups by airport");
await pg.locator(".rd-prefs:has(#lighting) summary").first().click();
await pg.locator("#rd-voice-test").click();
await pg.waitForTimeout(400);
ok(await pg.evaluate(() => window.__spoken.some((t) => /cleared for takeoff/.test(t))), "Test voice sends speech after the tap (unlock + speak)");
const firstCard = await pg.locator(".rd-missions[data-group=nontowered] .rd-mcard h3").first().textContent();
ok(firstCard.includes("first traffic pattern"), `first non-towered mission is the first pattern (${firstCard})`);
ok((await pg.locator(".rd-term").count()) > 5, "hub has tappable terms");
await pg.locator(".rd-term").first().click();
ok(await pg.locator(".rd-pop:not([hidden])").count() === 1, "tapping a term opens a definition");
await pg.mouse.click(5, 5);
let mf = await minFont();
ok(mf.min >= 11, `hub min font ${mf.min}px (${mf.where})`);
await shot("hub");
{ const a = await pg.evaluate(() => window.__rdFrames || 0); await pg.waitForTimeout(1200); const c = await pg.evaluate(() => window.__rdFrames || 0); ok(c - a === 0, `hub renders 0 3D frames (${c - a})`); }

async function startMission(id) {
  await pg.goto("http://127.0.0.1:8765/radio/");
  await pg.waitForSelector("[data-mission]");
  await pg.locator(`[data-mission="${id}"] h3`).click();
  await pg.waitForFunction(() => window.__rd && window.__rd.step);
  await pg.waitForTimeout(600);
}

async function waitIdle() {
  await pg.waitForFunction(() => !window.__rd.state.moving, null, { timeout: 30000 });
  await pg.waitForTimeout(250);
}

// Drive a mission using each step's own example call; `say(step)` can rewrite the call (e.g. intentions).
async function startProbe() {
  await pg.evaluate(() => {
    window.__probe = { worst: 0, where: "", n: 0, last: null, ev: [] };
    clearInterval(window.__probeT);
    window.__probeT = setInterval(() => {
      const sc = window.__rd && window.__rd.scene; if (!sc) return;
      const s = sc.getState(); const p = window.__probe;
      if (p.last) {
        const dx = s.x - p.last.x, dz = s.z - p.last.z, d = Math.hypot(dx, dz);
        if (d > 0.35 && d < 40) {
          const trav = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
          const diff = Math.abs(((s.hdg - trav + 540) % 360) - 180);
          p.n++;
          if (diff > 75 && p.ev.length < 6) p.ev.push(((window.__rd.step || {}).id) + " hdg " + s.hdg.toFixed(0) + " trav " + trav.toFixed(0) + " moving " + s.moving + " prog " + (s.animProgress||0).toFixed(2));
          if (diff > p.worst) { p.worst = diff; p.where = (window.__rd.step || {}).id + " hdg " + s.hdg.toFixed(0) + " travel " + trav.toFixed(0) + " y " + s.y.toFixed(1); }
        }
      }
      p.last = { x: s.x, z: s.z };
    }, 50);
  });
}

async function fly(say = (st) => st.hint, { onTng = null, maxSteps = 80, skip = true } = {}) {
  for (let n = 0; n < maxSteps; n++) {
    if (await pg.locator(".rd-debrief").count()) return true;
    const st = await pg.evaluate(() => { const s = window.__rd.step; if (!s) return null; return { id: s.id, kind: s.kind, hint: s.hint, freqKey: s.freqKey, tng: !!s.tng, decide: !!s.decide, correct: (s.choices || []).find((c) => c.correct)?.label, intentKw: (s.evalSpec?.keywords || []).some((k) => k && k.intent && !k.optional) }; });
    if (!st) { await pg.waitForTimeout(300); continue; }
    if (st.kind === "listen") {
      await pg.locator("#fs-listen-next").click();
    } else if (st.kind === "taxi") {
      await waitIdle();
      await pg.locator(".fs-taxi-btn", { hasText: st.correct }).first().click();
      if (st.tng && onTng) { await pg.waitForTimeout(1800); await onTng(st); }
      const skip = pg.locator("#fs-skip-anim");
      await pg.waitForTimeout(400);
      if (skip && await skip.count()) await skip.click().catch(() => {});
      await waitIdle();
    } else {
      if (st.freqKey) {
        const fb = pg.locator(`.fs-freq[data-fkey="${st.freqKey}"]`);
        if (await fb.count()) await fb.click();
        await pg.waitForTimeout(150);
      }
      const text = say(st);
      const input = pg.locator("#fs-type-in");
      if (!(await input.count())) { await pg.locator('[data-inmode="type"]').click(); }
      await pg.locator("#fs-type-in").fill(text);
      await pg.locator("#fs-type-form button[type=submit]").click();
      await pg.waitForTimeout(700);
      const fbTitle = await pg.evaluate(()=>document.querySelector(".fs-fb b")?.textContent || "");
      const moved = await pg.evaluate((id) => (window.__rd.step || {}).id !== id || !!document.querySelector(".rd-debrief"), st.id);
      if (!moved && !/^Excellent|Good call|Asked/.test(fbTitle || "")) {
        const body = await pg.locator("#fs-dock").innerText().catch(() => "");
        ok(false, `${st.id}: call not passed: ${body.slice(0, 200)}`);
        return false;
      }
      const cont = pg.locator("#fs-continue-btn");
      // A correct call can auto-advance as the controller finishes speaking.
      // A detached Continue is only expected if the actual lesson advanced.
      if (!moved && await cont.count()) {
        try { await cont.click({timeout:2000}); }
        catch (err) {
          if (!await pg.evaluate(id=>!!document.querySelector(".rd-debrief") ||
            (window.__rd?.step && window.__rd.step.id!==id),st.id)) throw err;
        }
      }
      await pg.waitForFunction(id=>document.querySelector(".rd-debrief") ||
        (window.__rd?.step && window.__rd.step.id!==id),st.id,{timeout:5000});
      await pg.waitForTimeout(500);
    }
    await pg.waitForTimeout(200);
  }
  return pg.locator(".rd-debrief").count();
}

// ---------- Non-towered: first pattern, one touch-and-go then full stop ----------
await startMission("sqf-pattern-first");
await pg.waitForTimeout(1500);
const f0 = await pg.evaluate(() => window.__rdFrames || 0);
await pg.waitForTimeout(3000);
const f1 = await pg.evaluate(() => window.__rdFrames || 0);
ok(f1 - f0 >= 30 && f1 - f0 <= 96, `mission animates (prop/strobes) at <=30 fps: ${f1 - f0} frames in 3 s`);
mf = await minFont();
ok(mf.min >= 11, `mission HUD min font ${mf.min}px (${mf.where})`);
await shot("pattern_downwind");
await startProbe();
let tngShot = false;
let finals = 0;
const done1 = await fly((st) => {
  if (st.intentKw && /final/.test(st.id)) { finals++; return finals === 1 ? st.hint.replace("full stop", "touch and go") : st.hint.replace("touch and go", "full stop"); }
  return st.hint;
}, { skip: false, onTng: async () => { if (!tngShot) { tngShot = true; await shot("touch_and_go"); } } });
const probe = await pg.evaluate(() => window.__probe);
ok(probe.n > 50 && probe.worst < 75, `heading follows travel (worst ${probe.worst.toFixed(0)}° over ${probe.n} samples: ${probe.where}) ${probe.ev.join(" | ")}`);
ok(done1, "non-towered pattern flown to debrief");
{ const a = await pg.evaluate(() => window.__rdFrames || 0); await pg.waitForTimeout(1500); const c = await pg.evaluate(() => window.__rdFrames || 0); ok(c - a === 0, `debrief renders 0 3D frames (${c - a})`); }
const deb = await pg.evaluate(() => document.querySelector(".rd-debrief")?.innerText || "");
ok(/1 touch-and-go, then a full stop/.test(deb), "debrief reports 1 touch-and-go then a full stop");
const ov = await pg.evaluate(() => { const a = document.querySelector(".rd-debrief-label").getBoundingClientRect(), h = document.querySelector(".rd-debrief-h").getBoundingClientRect(); return a.bottom <= h.top + 1; });
ok(ov, "debrief label sits above the heading (no overlap)");
await shot("debrief");

// ---------- Traffic call: speaker in the scene, on the GPS, camera focus + cue card ----------
await startMission("sqf-busy-saturday");
await pg.evaluate(() => { window.speechSynthesis.speak = (u) => { setTimeout(() => { u.onstart && u.onstart(); setTimeout(() => u.onend && u.onend(), 3000); }, 5); }; });
await pg.locator('.fs-freq[data-fkey="ctaf"]').click();
await pg.waitForTimeout(400);
await pg.locator("#fs-listen-replay").click();
await pg.waitForTimeout(1600);
const tf = await pg.evaluate(() => {
  const f = window.__rd.scene.getSpeakerFocus();
  const card = document.querySelector("#fs-spk-pill");
  const r = (sel) => { const e = document.querySelector(sel); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return b.width ? b : null; };
  const over = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const c = r("#fs-spk-pill"), g = r("#fs-gps"), a = r(".fs-atc"), d = r("#fs-dock") || r(".fs-dock");
  const gpsText = [...document.querySelectorAll("#fs-gps-map text")].map((t) => t.textContent);
  return { type: f && f.type, label: f && f.label, card: card && !card.hidden ? card.innerText : "", overlap: [over(c, g) && "gps", over(c, a) && "atc", over(c, d) && "dock"].filter(Boolean).join(",") + (c ? ` card ${c.top|0}-${c.bottom|0} gps ${g && g.bottom|0} atc ${a && (a.top|0)}-${a && (a.bottom|0)}` : ""), gpsText, traffic: window.__rd.scene.getTrafficPositions().map((t) => t.label) };
});
ok(tf.type === "traffic" && /Bonanza 44B/.test(tf.label), `camera focuses the talking aircraft (${tf.type} ${tf.label})`);
ok(tf.traffic.includes("Bonanza 44B"), "talking aircraft exists in the 3D scene");
ok(tf.gpsText.some((t) => /Bonanza 44B/.test(t)), `talking aircraft is labelled on the GPS (${tf.gpsText.join(",")})`);
ok(/o'clock/i.test(tf.card) && /number 2|follow/i.test(tf.card), `cue card says where it is and what to do (${tf.card.replace(/\n/g, " / ").slice(0, 120)})`);
ok(!/gps|atc|dock/.test(tf.overlap.split(" card")[0]), `cue card overlaps nothing (GPS, ATC text, dock) ${tf.overlap}`);
await shot("traffic_call");

// ---------- Non-towered inbound view ----------
await startMission("sqf-inbound");
await pg.waitForTimeout(2500);
await shot("inbound");
const gps = await pg.locator("#fs-gps-telem").innerText();
ok(/10\.0 NM/.test(gps), `GPS at the 10-mile call shows 10.0 NM (${gps.replace(/\n/g, " ")})`);

// ---------- Towered arrival (default full stop) ----------
await startMission("sqr-arrival");
await pg.waitForTimeout(1200);
await shot("tower");
const done2 = await fly();
ok(done2, "towered arrival flown to debrief");

ok(await pg.evaluate(() => window.__spoken.length) > 1, "tower/ground transmissions were sent to speech synthesis");
const real = errs.filter((e) => !/favicon|404/.test(e));
ok(real.length === 0, `console errors: ${real.slice(0, 3).join(" | ")}`);
await b.close();
console.log(bad ? `radio-v8 (${dev.tag}): ${bad} FAILED` : `radio-v8 (${dev.tag}): all passed`);
process.exit(bad ? 1 : 0);
