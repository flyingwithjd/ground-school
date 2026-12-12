import {runwayPlan,reciprocal} from "../radio/data/runways.js";
// Unit & integrity tests for Squawk School Radio Trainer (/radio/ — KSQR & KSQF).
// Verifies callsigns, parallel runway parsing (28R/28L), bank direction math, AIM spoken checklist order,
// strict altitude/hold-short checks, choreographed trafficMoves node validity, and all 9 curated + 20 random flights.

import assert from "node:assert/strict";
import { AIRPORTS, createAirport, randomWeather, FEET_PER_UNIT } from "../radio/data/airports.js";
import { MISSION_CATALOG, secondLeg, generateRandomMission, pickAmbientChatter } from "../radio/data/missions.js";
import { buildCallsign, randomTail, sanitizeTail, speakFreq, speakRunway } from "../radio/js/callsign.js";
import { evaluateTransmission, detectIntent, repairTranscript } from "../radio/js/evaluator.js";

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}\n`, err);
    process.exitCode = 1;
  }
}

test("callsign sanitization & AIM 4-2-4 formatting", () => {
  assert.equal(sanitizeTail("n738kt"), "N738KT");
  assert.equal(sanitizeTail("418jd"), "N418JD");
  const cs = buildCallsign("N172SP", "Skyhawk");
  assert.equal(cs.fullSpoken, "Skyhawk One Seven Two Sierra Papa");
  assert.equal(cs.abbrevSpoken, "Skyhawk Two Sierra Papa");
  assert.equal(cs.slangSpoken, "Two Sierra Papa");

  const nov = buildCallsign("N914CA", "November");
  assert.equal(nov.fullSpoken, "November Niner One Four Charlie Alfa");

  for (let i = 0; i < 20; i++) {
    const rt = randomTail("N172SP");
    assert.match(rt, /^N[1-9][A-Z0-9]{2,4}$/);
    assert.notEqual(rt, "N172SP");
  }
});

test("KSQR & KSQF frequency & parallel runway formatting", () => {
  assert.equal(speakFreq("118.1", { slang: false }), "one one eight point one");
  assert.equal(speakFreq("118.1", { slang: true }), "eighteen one");
  assert.equal(speakFreq("121.7", { slang: true, groundShort: true }), "point seven");
  assert.equal(speakRunway("28R"), "two eight right");
  assert.equal(speakRunway("28L"), "two eight left");
  assert.equal(speakRunway("30"), "three zero");
});

test("real-world KSQR (Class C) & KSQF (Non-Towered) airport definitions & true headings", () => {
  const boi = AIRPORTS.KSQR;
  const eul = AIRPORTS.KSQF;
  assert.ok(boi && eul);
  assert.equal(boi.freqs.atis.freq, "127.4");
  assert.equal(boi.freqs.ground.freq, "121.7");
  assert.equal(boi.freqs.tower.freq, "118.1");
  assert.equal(boi.freqs.approach.freq, "124.6");
  assert.equal(boi.nodes.inbound_e.distNm, 10.0);
  assert.equal(boi.nodes.rwy_28r_lu.hdg, 280);
  assert.ok(boi.towerPos && boi.towerPos.y > 10);

  assert.equal(eul.freqs.awos.freq, "118.325");
  assert.equal(eul.freqs.ctaf.freq, "122.8");
  assert.equal(eul.nodes.inbound_ne.distNm, 10.0);
  assert.equal(eul.nodes.inbound_sw.distNm, 8.0);
  assert.equal(eul.nodes.rwy_30_lu.hdg, 300);
});

test("strict altitude, callsign & AIM spoken checklist order on KSQF inbound", () => {
  const cs = buildCallsign("N831FW", "Skyhawk");
  const w = { atisCode: "M", atisWord: "Mike", altimeter: "30.05", windDir: 300, windSpd: 9 };
  const m = MISSION_CATALOG.find((x) => x.id === "sqf-inbound");
  const run = m.build(cs, w, "guided");
  const step10 = run.steps.find((s) => s.id === "ctaf-10mi");

  // Missing altitude -> MUST NOT pass!
  const noAlt = evaluateTransmission(
    "Squawk Field traffic, Skyhawk 831FW, 10 miles northeast, inbound right downwind Runway 30, Squawk Field",
    step10.evalSpec,
    { callsign: cs, weather: w, airport: AIRPORTS.KSQF, abbrevAllowed: false }
  );
  assert.equal(noAlt.passed, false);
  assert.ok(noAlt.missingCritical.some((x) => x.includes("Altitude")));

  // Complete spoken call -> PASS 100% AND checklist in natural AIM spoken order!
  const goodSpoken = evaluateTransmission(
    "Squawk Field traffic, Skyhawk eight three one foxtrot whiskey, ten miles northeast at four thousand five hundred, inbound right downwind runway three zero, Squawk Field",
    step10.evalSpec,
    { callsign: cs, weather: w, airport: AIRPORTS.KSQF, abbrevAllowed: false }
  );
  assert.equal(goodSpoken.passed, true);
  assert.equal(goodSpoken.perfect, true);
  const labels = goodSpoken.checklist.map((c) => c.label);
  const idxFac = labels.findIndex((l) => l.includes("Squawk Field"));
  const idxCs = labels.findIndex((l) => l.includes("Callsign"));
  const idxPos = labels.findIndex((l) => l.includes("Position"));
  const idxAlt = labels.findIndex((l) => l.includes("Altitude"));
  const idxRwy = labels.findIndex((l) => l.includes("Runway"));
  assert.ok(idxFac < idxCs && idxCs < idxPos && idxPos < idxAlt && idxAlt < idxRwy, `Checklist out of order: ${labels.join(" | ")}`);
});

test("KSQR parallel runway hold-short (28R) & slang frequency ('point seven')", () => {
  const cs = buildCallsign("N738KT", "Skyhawk");
  const w = { atisCode: "B", atisWord: "Bravo", altimeter: "30.02", windDir: 280, windSpd: 9 };

  const mHs = MISSION_CATALOG.find((x) => x.id === "sqr-holdshort-hs1").build(cs, w, "real");
  const hsStep = mHs.steps.find((s) => s.id === "readback-hs28r");

  const bad = evaluateTransmission("Runway 28 Left via Bravo, Foxtrot, Skyhawk 8KT", hsStep.evalSpec, {
    callsign: cs, weather: w, airport: AIRPORTS.KSQR, abbrevAllowed: true,
  });
  assert.equal(bad.passed, false);
  assert.equal(bad.needsReadback, true);

  const good = evaluateTransmission("Runway two eight left via bravo, foxtrot, hold short of runway two eight right, Skyhawk eight kilo tango", hsStep.evalSpec, {
    callsign: cs, weather: w, airport: AIRPORTS.KSQR, abbrevAllowed: true,
  });
  assert.equal(good.passed, true);

  const mArr = MISSION_CATALOG.find((x) => x.id === "sqr-arrival").build(cs, w, "real");
  const p7 = mArr.steps.find((s) => s.id === "readback-point-seven");
  const resP7 = evaluateTransmission("Ground point seven, Skyhawk 8KT", p7.evalSpec, {
    callsign: cs, weather: w, airport: AIRPORTS.KSQR, abbrevAllowed: true,
  });
  assert.equal(resP7.passed, true);
});

const HINT_IMPERFECT = [];

function verifyMissionMeta(meta, cs, realism, opts = {}, selection) {
  const ap = selection ? createAirport(meta.airportId,selection) : AIRPORTS[meta.airportId];
  assert.ok(ap, `Airport ${meta.airportId} exists`);
  const w = randomWeather(meta.airportId,ap);
  const run = runwayPlan(meta.airportId,selection).scenario(meta.build(cs, w, realism, opts));
  assert.ok(ap.nodes[run.startNode], `${meta.id}: startNode ${run.startNode} exists`);
  const ids = run.steps.map((s) => s.id);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  assert.equal(dup.length, 0, `${meta.id} (${opts.landingType || "default"}): duplicate step ids ${dup.join(", ")}`);

  const trafficIds = new Set();
  for (const t of run.initialTraffic || []) {
    assert.equal(t.speed, undefined, `${meta.id}: traffic "${t.label}" must not drift continuously`);
    if (t.id) trafficIds.add(t.id);
    if (t.nodeId) assert.ok(ap.nodes[t.nodeId], `${meta.id}: traffic nodeId ${t.nodeId} exists`);
  }

  let abbrevAllowed = false;
  for (const step of run.steps) {
    if (step.stageTraffic) {
      trafficIds.clear();
      for(const actor of step.stageTraffic) {
        assert.ok(ap.nodes[actor.nodeId],actor.nodeId);
        trafficIds.add(actor.id);
      }
    }
    if (step.freqKey) {
      assert.ok(ap.freqs[step.freqKey], `${meta.id}/${step.id}: freqKey ${step.freqKey} exists`);
    }
    if (step.routeHint) {
      for (const nid of step.routeHint) {
        assert.ok(ap.nodes[nid], `${meta.id}/${step.id}: routeHint node ${nid} exists`);
      }
    }
    if (step.kind === "taxi") {
      assert.ok(step.choices.some((c) => c.correct), `${meta.id}/${step.id}: has correct choice`);
      for (const ch of step.choices) {
        for (const nid of ch.path || []) {
          assert.ok(ap.nodes[nid], `${meta.id}/${step.id}: path node ${nid} exists`);
        }
        for (const mv of ch.trafficMoves || []) {
          assert.ok(trafficIds.has(mv.id), `${meta.id}/${step.id}: trafficMove id ${mv.id} matches active traffic`);
          for (const nid of mv.path || []) {
            assert.ok(ap.nodes[nid], `${meta.id}/${step.id}: trafficMove node ${nid} exists`);
          }
        }
      }
    }
    if (step.kind === "transmit" || step.kind === "readback") {
      assert.ok(step.hint, `${meta.id}/${step.id}: has hint`);
      const res = evaluateTransmission(step.hint, step.evalSpec, {
        callsign: cs, weather: w, airport: ap, abbrevAllowed,
      });
      assert.equal(
        res.passed,
        true,
        `${meta.id}/${step.id} (${cs.tail}, ${realism}) hint failed: "${step.hint}" -> ${res.summary}`
      );
      if (!res.perfect) HINT_IMPERFECT.push(`${meta.id}/${step.id} [${opts.landingType || "default"}/${realism}]: "${step.hint}" -> ${res.summary}`);
      if (step.atcReply?.setsAbbrev) abbrevAllowed = true;
    }
  }
}

test("all 36 runway orientations keep reciprocal signs, pattern heights, headings and calls in sync",()=>{
  const cs=buildCallsign("N831FW");
  for(let n=1;n<=36;n++) {
    const selection={field:n,tower:n};
    for(const id of Object.keys(AIRPORTS)) {
      const ap=createAirport(id,selection);
      const field=id==="KSQF";
      assert.equal(ap.elevation,0);
      assert.equal(ap.tpa,1000);
      assert.equal(ap.nodes[field?"dw_30":"dw_mid"].altFt,1000);
      assert.equal(ap.nodes[field?"rwy_30_lu":"rwy_28r_lu"].hdg,n*10);
      assert.deepEqual(ap.runways[0].ends,[reciprocal(n)+(field?"":"L"),n+(field?"":"R")]);
      assert.equal(ap.activeRunway,ap.runways[0].ends[1]);
      if(field) assert.equal(ap.nodes.midfield_over.altFt,1500);
      for(const node of Object.values(ap.nodes)) {
        assert.equal(Math.round(node.y*FEET_PER_UNIT),node.altFt);
        if(node.ground) assert.equal(node.altFt,0);
      }
    }
    for(const meta of [...MISSION_CATALOG,secondLeg,generateRandomMission(n%2?"towered":"nontowered")])
      verifyMissionMeta(meta,cs,"guided",{},selection);
  }
});

test("all 9 KSQR/KSQF curated missions + 20 generated random flights pass end-to-end & traffic choreography checks", () => {
  const tails = [
    ["N172SP", "Skyhawk"],
    ["N831FW", "Skyhawk"],
    ["N12345", "Skyhawk"],
    ["N731XB", "Archer"],
    ["N418JD", "Archer"],
    ["N7392K", "November"],
  ];

  for (const [tail, type] of tails) {
    const cs = buildCallsign(tail, type);
    for (const realism of ["guided", "real"]) {
      for (const m of MISSION_CATALOG) {
        for (const intents of [[], ["tng", "full"], ["tng", "tng"]]) {
          verifyMissionMeta(m, cs, realism, { intents });
        }
      }
    }
  }

  const csRand = buildCallsign("N831FW", "Skyhawk");
  for (let i = 0; i < 20; i++) {
    const scope = i % 3 === 0 ? "towered" : i % 3 === 1 ? "nontowered" : "any";
    const rm = generateRandomMission(scope);
    for (const intents of [[], ["tng"]]) {
      verifyMissionMeta(rm, csRand, i % 2 === 0 ? "guided" : "real", { intents });
    }
  }
  assert.equal(HINT_IMPERFECT.length, 0, `Hints must score a flawless 100%:\n${[...new Set(HINT_IMPERFECT)].slice(0, 12).join("\n")}`);
});

test("speech repair: mis-heard aviation words pass, wrong leg or side never does", () => {
  const cs = buildCallsign("N172SP", "Skyhawk");
  const w = { atisCode: "M", atisWord: "Mike", altimeter: "30.05", windDir: 300, windSpd: 9 };
  const ctx = { callsign: cs, weather: w, airport: AIRPORTS.KSQF, abbrevAllowed: true };
  const spec = (label, any) => ({ facility: ["squawk field"], callsign: true, allowAbbrev: true, runway: "30", runwayCritical: true, ctafClosing: true, keywords: [{ any, label, critical: true }] });
  const dw = spec("Right downwind", ["right downwind", "downwind"]);
  const say = (t, sp) => evaluateTransmission(t, sp, ctx);
  assert.equal(say("Squawk Field traffic, Skyhawk two sierra papa, right down when runway three zero, Squawk Field", dw).perfect, true, "down when -> downwind");
  assert.equal(say("squawk field traffic skyhawk 2 sierra papa right down wind runway tree zero squawk field", dw).perfect, true, "down wind + tree");
  assert.equal(say("Squawk Field traffic, Skyhawk 2SP, downwind runway 30, Squawk Field", dw).passed, false, "side is required");
  const lb = say("Squawk Field traffic, Skyhawk 2SP, left downwind runway 30, Squawk Field", dw);
  assert.equal(lb.passed, false, "wrong side fails");
  assert.ok(lb.polishTips.some((t) => /left downwind/.test(t)), "wrong-side coaching");
  const rb = spec("Right base", ["right base"]);
  assert.equal(say("Squawk Field traffic, Skyhawk 2SP, turning right bass runway 30, Squawk Field", rb).perfect, true, "bass -> base");
  assert.equal(say("Squawk Field traffic, Skyhawk 2SP, turning left base runway 30, Squawk Field", rb).passed, false, "left base != right base");
  assert.equal(say("Squawk Field traffic, Skyhawk 2SP, right downwind runway 30, Squawk Field", rb).passed, false, "downwind != base");
  assert.equal(repairTranscript("cross when"), "crosswind");
  assert.equal(repairTranscript("finals"), "final");
  assert.equal(detectIntent("final runway 30 touching go"), "tng");
  assert.equal(detectIntent("final runway 30 full-stop"), "full");
  assert.equal(detectIntent("final runway 30 fool stop"), "full");
  assert.equal(detectIntent("final runway 30"), null);
});

test("intentions are spoken on final; missing intent can't be 100%; closing name still scored", () => {
  const cs = buildCallsign("N831FW", "Skyhawk");
  const w = { atisCode: "M", atisWord: "Mike", altimeter: "30.05", windDir: 300, windSpd: 9 };
  const ctx = { callsign: cs, weather: w, airport: AIRPORTS.KSQF, abbrevAllowed: false };
  const run = MISSION_CATALOG.find((x) => x.id === "sqf-inbound").build(cs, w, "guided", { intents: [] });
  const base = run.steps.find((s) => s.id === "ctaf-base");
  const fin = run.steps.find((s) => s.id === "ctaf-final");
  assert.ok(base && fin && fin.decide, "base + deciding final exist");
  assert.ok(!base.evalSpec.keywords.some((k) => k.intent), "no intent required on base");
  assert.equal(evaluateTransmission(base.hint, base.evalSpec, ctx).perfect, true, base.hint);
  const noClose = evaluateTransmission(base.hint.replace(/,?\s*Squawk Field\.?\s*$/i, ""), base.evalSpec, ctx);
  assert.equal(noClose.perfect, false);
  assert.ok(noClose.checklist.some((c) => c.label === "Closing (Squawk Field)" && !c.ok));
  const full = evaluateTransmission(fin.hint, fin.evalSpec, ctx);
  assert.equal(full.perfect, true, fin.hint);
  assert.equal(full.intent, "full");
  const tng = evaluateTransmission(fin.hint.replace("full stop", "touch and go"), fin.evalSpec, ctx);
  assert.equal(tng.perfect, true);
  assert.equal(tng.intent, "tng");
  const none = evaluateTransmission(fin.hint.replace(/,?\s*full stop/i, ""), fin.evalSpec, ctx);
  assert.equal(none.passed, true, "still passes");
  assert.equal(none.perfect, false, "but not 100%");
  assert.ok(none.score < 100);
  assert.equal(none.intent, null);
});

// Mirrors app.js: when a deciding call is passed with an intention, rebuild with that intention for its lap.
function decide(meta, cs, w, intents, stepId, intent) {
  const next = intents.slice();
  const run0 = meta.build(cs, w, "guided", { intents });
  const step = run0.steps.find((s) => s.id === stepId);
  const decides = (x) => x.decide || (x.evalSpec?.keywords || []).some((k) => k && k.intent && !k.optional);
  assert.ok(step && decides(step), `${stepId} decides`);
  next.length = step.lap || 0;
  next[step.lap || 0] = intent;
  const run1 = meta.build(cs, w, "guided", { intents: next });
  const i0 = run0.steps.findIndex((s) => s.id === stepId);
  const i1 = run1.steps.findIndex((s) => s.id === stepId);
  assert.equal(i0, i1, "steps before the decision are unchanged");
  assert.deepEqual(run0.steps.slice(0, i0).map((s) => s.id), run1.steps.slice(0, i1).map((s) => s.id));
  return { intents: next, run: run1 };
}

test("touch-and-go loop: circuits repeat until the pilot says full stop (non-towered and towered)", () => {
  const cs = buildCallsign("N831FW", "Skyhawk");
  const wf = randomWeather("KSQF");
  const pf = MISSION_CATALOG.find((x) => x.id === "sqf-pattern-first");
  let st = { intents: [], run: pf.build(cs, wf, "guided", { intents: [] }) };
  let ids = st.run.steps.map((s) => s.id);
  assert.equal(ids[ids.length - 1], "pf-clear", "default ends with full-stop landing and clear call");
  st = decide(pf, cs, wf, st.intents, "pf-final", "tng");
  ids = st.run.steps.map((s) => s.id);
  for (const id of ["pf-tng-runway", "pf-tng-crosswind", "pf-tng-rejoin", "pf-l1-downwind", "pf-l1-base", "pf-l1-final", "pf-l1-clear"]) assert.ok(ids.includes(id), `${id} in ${ids.join(",")}`);
  const tngPath = st.run.steps.find((s) => s.id === "pf-tng-runway").choices[0].path;
  for (const n of ["rwy_30_td", "rwy_30_rot", "upwind_30"]) assert.ok(tngPath.includes(n), `T&G path includes ${n}`);
  st = decide(pf, cs, wf, st.intents, "pf-l1-final", "tng");
  assert.ok(st.run.steps.some((s) => s.id === "pf-l2-final"), "third circuit");
  st = decide(pf, cs, wf, st.intents, "pf-l2-final", "full");
  ids = st.run.steps.map((s) => s.id);
  assert.equal(ids[ids.length - 1], "pf-l2-clear");
  assert.equal(ids.filter((x) => /tng-runway/.test(x)).length, 2, "two touch-and-goes then a full stop");
  // Call turning base, then report final after rolling onto centerline.
  const lastNode = (step) => (step.choices || []).find((c) => c.correct)?.path?.slice(-1)[0];
  const iB = ids.indexOf("pf-l1-base"), iF = ids.indexOf("pf-l1-final");
  assert.equal(lastNode(st.run.steps[iB - 1]), "dw_30_ext");
  assert.equal(lastNode(st.run.steps[iF - 1]), "final_30");

  const wt = randomWeather("KSQR");
  const arr = MISSION_CATALOG.find((x) => x.id === "sqr-arrival");
  const run0 = arr.build(cs, wt, "guided", { intents: [] });
  const dec0 = run0.steps.find((s) => (s.evalSpec?.keywords || []).some((k) => k && k.intent && !k.optional));
  assert.ok(dec0, "towered arrival has a deciding call");
  let t = decide(arr, cs, wt, [], dec0.id, "tng");
  ids = t.run.steps.map((s) => s.id);
  assert.ok(ids.includes("arr-l1-midfield") && ids.includes("arr-l1-rb-clr"), ids.join(","));
  const mid = t.run.steps.find((s) => s.id === "arr-l1-midfield");
  assert.match(mid.atcReply.text, /cleared to land/);
  t = decide(arr, cs, wt, t.intents, "arr-l1-midfield", "tng");
  const mid2 = t.run.steps.find((s) => s.id === "arr-l1-midfield");
  assert.match(mid2.atcReply.text, /cleared touch and go, make right closed traffic/);
  const rb = t.run.steps.find((s) => s.id === "arr-l1-rb-clr");
  const rbOk = evaluateTransmission(rb.hint, rb.evalSpec, { callsign: cs, weather: wt, airport: AIRPORTS.KSQR, abbrevAllowed: true });
  assert.equal(rbOk.perfect, true, rb.hint);
});

test("every pilot you hear is placed in the scene where the call says", () => {
  const scene = (ap) => AIRPORTS[ap];
  for (const [ap, fk] of [["KSQR", "ground"], ["KSQR", "tower"], ["KSQF", "ctaf"]]) {
    for (let k = 0; k < 10; k++) {
      const c = pickAmbientChatter(ap, fk, ["Bonanza 88B"]);
      assert.ok(c && c.spawn, `${ap} ${fk} has a spawn`);
      assert.equal(c.spawn.id, c.trafficId);
      assert.ok(c.text.includes(c.spawn.label), "the callsign heard is the aircraft shown");
      assert.notEqual(c.spawn.label, "Bonanza 88B", "never duplicates mission traffic");
      for (const p of [c.spawn.nodeId, ...(c.spawn.path || [])]) if (typeof p === "string") assert.ok(scene(ap).nodes[p], `node ${p} exists at ${ap}`);
      assert.ok(c.cue && c.cue.length > 20, "has an interaction cue");
    }
  }
  // "6 miles east at 4,500": x = +6 NM * 90 units, y = (4500 - 2400) / 22
  const e = pickAmbientChatter("KSQF", "ctaf");
  assert.equal(e.spawn.x, 540); assert.equal(e.spawn.z, 0); assert.ok(Math.abs(e.spawn.y - (4500 - AIRPORTS.KSQF.elevation) / 22) < 1);
});

test("real voice transcript, registration boundaries and independent CTAF bookends", () => {
  const callsign = buildCallsign("N831FW","Skyhawk");
  const ctx = {callsign,airport:AIRPORTS.KSQF};
  const spec = MISSION_CATALOG.find(m=>m.id==="sqf-pattern-first").build(callsign,{},"guided").steps.find(s=>s.hint?.includes("turning right base")).evalSpec;
  const call = "squawkfield traffic Skyhawk 1 foxtrot whiskey turning right base 30 squat field";
  const grade = t=>evaluateTransmission(t,spec,ctx);
  assert.equal(grade(call).perfect,true);
  assert.equal(grade(call.replace("squawkfield traffic ","")).perfect,false);
  assert.equal(grade(call.replace(" 1 "," 921 ")).passed,false);
  assert.equal(grade(call.replace("30","12")).passed,false);
  assert.equal(grade(call.replace("right base","left base right base")).passed,false);
});
test("position reports match only the reported distance and compass sector",()=>{
  const callsign=buildCallsign("N831FW","Skyhawk");
  const airport=AIRPORTS.KSQF;
  const spec=MISSION_CATALOG.find(m=>m.id==="sqf-inbound").build(callsign,{},"guided").steps.find(s=>s.evalSpec?.altitude).evalSpec;
  const raw="squawkfield traffic Skyhawk 831 Fox Trot whiskey 10 miles north east at 4500 inbound for right downwind Runway 30 squat traffic";
  const grade=(pos,custom=spec)=>evaluateTransmission(raw.replace("10 miles north east",pos),custom,{voice:true,airport,callsign});
  for (const pos of ["10 miles north east","10 miles northeast","ten nautical miles north-east","10NM NE","10 mi. N.E.","10 mile to the northeast","one zero miles north east","ten miles due northeast","10 northeast","10 miles N E"]) {
    const result=grade(pos);
    assert.ok(result.passed,pos+" "+result.summary);
    assert.deepEqual(result.missingStandard,["Closing (Squawk Field)"]);
  }
  const dirs=["north","northeast","east","southeast","south","southwest","west","northwest"];
  for (const sector of dirs) {
    const custom={...spec,keywords:[{any:["10 miles "+sector],label:"Position",critical:true}]};
    for(const dir of dirs) assert.equal(grade("ten miles "+dir.replace(/^(north|south)(east|west)$/,"$1 $2"),custom).passed,sector===dir);
  }
  for(const pos of ["12 miles northeast","10 miles northwest","110 miles northeast","10 miles north","10 miles","10 miles northeast 8 miles southwest"]) assert.ok(!grade(pos).passed,pos);
});

test("departure prepositions do not change runway numbers",()=>{
  const callsign=buildCallsign("N831FW","Skyhawk");
  const spec=MISSION_CATALOG.find(m=>m.id==="sqf-dep").build(callsign,{},"guided").steps.find(s=>s.id==="ctaf-depart").evalSpec;
  const call="squawkfield traffic Skyhawk 1 foxtrot whiskey taking Runway 30 for departure to the north squawk field";
  const grade=t=>evaluateTransmission(t,spec,{callsign,airport:AIRPORTS.KSQF});
  for (const number of ["30","three zero","3 0","3-0"]) {
    assert.ok(grade(call.replace("30",number)).perfect,number);
  }
  const grouped=grade(call.replace("30","thirty"));
  assert.ok(grouped.passed && !grouped.perfect);
  assert.match(grouped.polishTips.join(" "),/runway three zero/);
  assert.match(grade(call).polishTips.join(" "),/runway three zero/);
  assert.ok(grade(call.replace("for departure ","")).perfect);
  for (const number of ["34","three four","thirty four","12"]) {
    assert.ok(!grade(call.replace("30",number)).passed,number);
  }
});
test("ground instructions bind each runway to its action and preserve route order",()=>{
  const callsign = buildCallsign("N831FW","Skyhawk");
  const run=MISSION_CATALOG.find(m=>m.id==="sqr-holdshort-hs1").build(callsign,{},"guided");
  const grade=(text,id="readback-hs28r")=>evaluateTransmission(text+" Skyhawk 831FW",run.steps.find(s=>s.id===id).evalSpec,{callsign,airport:AIRPORTS.KSQR});
  assert.ok(grade("Runway 28L via Bravo Foxtrot hold short 28R").perfect);
  assert.ok(grade("Runway 28R correction 28L via Bravo Foxtrot hold short 28R").perfect);
  assert.ok(!grade("Runway 28 right via bravo foxtrot hold short runway 28 left").passed);
  assert.ok(!grade("Runway 28 left via foxtrot bravo hold short runway 28 right").passed);
  assert.ok(!grade("Cross runway 28 left at foxtrot alpha to 28 right tower 118.1","readback-cross28r").passed);
});

test("Squawk Field voice only aliases in airport positions",()=>{
  const callsign=buildCallsign("N831FW","Skyhawk");
  const ctx={callsign,airport:AIRPORTS.KSQF,voice:true};
  const spec=MISSION_CATALOG.find(m=>m.id==="sqf-pattern-first").build(callsign,{},"guided").steps.find(s=>s.id==="pf-base").evalSpec;
  for(const first of ["scott field","rockfield","Scottfield","Rock Field","quack field","kwock-filled","QuawkField","Quackfeeld"]) {
    for (const end of ["Scott Field","rockfield","rock-field.","scott field traffic","quack field","kwalkfield."]) {
      const text=first+" traffic Skyhawk 1 foxtrot whiskey turning right base 30 "+end;
      assert.ok(evaluateTransmission(text,spec,ctx).perfect,text);
      assert.ok(!evaluateTransmission(text,spec,{...ctx,voice:false}).passed);
      assert.ok(!evaluateTransmission(text.replace("right base","left base"),spec,ctx).passed);
      assert.ok(!evaluateTransmission(text.replace("30","12"),spec,ctx).passed);
    }
  }
  assert.ok(!evaluateTransmission("Boulder Field traffic Skyhawk 1FW right base 30 Boulder Field",spec,ctx).passed);
});
test("callsign letters do not provide ATIS, taxi route or clearance",()=>{
  const callsign=buildCallsign("N731XB","Skyhawk");
  const ctx={callsign,airport:AIRPORTS.KSQR,weather:{atisCode:"B",atisWord:"Bravo"}};
  const text="Skyhawk seven three one X-ray Bravo";
  assert.ok(!evaluateTransmission(text,{atis:true},ctx).passed);
  assert.ok(evaluateTransmission(text+" with information Bravo",{atis:true},ctx).perfect);
  const taxi={taxiways:["B"],taxiCritical:true};
  assert.ok(!evaluateTransmission("via Alpha "+text,taxi,ctx).passed);
  assert.ok(!evaluateTransmission("Runway 28 right "+text,taxi,ctx).passed);
  assert.ok(!evaluateTransmission("via Bravo Foxtrot "+text,taxi,ctx).passed);
});
if (!process.exitCode) {
  console.log(`radio-unit: ${passed} test suites passed (${MISSION_CATALOG.length} curated missions + 20 random flights verified).`);
}
