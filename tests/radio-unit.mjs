// Unit & integrity tests for Squawk School Radio Trainer (/radio/ — KSQR & KSQF).
// Verifies callsigns, parallel runway parsing (28R/28L), bank direction math, AIM spoken checklist order,
// strict altitude/hold-short checks, choreographed trafficMoves node validity, and all 9 curated + 20 random flights.

import assert from "node:assert/strict";
import { AIRPORTS, randomWeather } from "../radio/data/airports.js";
import { MISSION_CATALOG, generateRandomMission } from "../radio/data/missions.js";
import { buildCallsign, randomTail, sanitizeTail, speakFreq, speakRunway } from "../radio/js/callsign.js";
import { evaluateTransmission } from "../radio/js/evaluator.js";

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

function verifyMissionMeta(meta, cs, realism, opts = {}) {
  const ap = AIRPORTS[meta.airportId];
  assert.ok(ap, `Airport ${meta.airportId} exists`);
  const w = randomWeather(meta.airportId);
  const run = meta.build(cs, w, realism, opts);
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
          assert.ok(trafficIds.has(mv.id), `${meta.id}/${step.id}: trafficMove id ${mv.id} matches initialTraffic`);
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

test("all 9 KSQR/KSQF curated missions + 20 generated random flights pass end-to-end & traffic choreography checks", () => {
  const tails = [
    ["N172SP", "Skyhawk"],
    ["N831FW", "Skyhawk"],
    ["N418JD", "Archer"],
    ["N7392K", "November"],
  ];

  for (const [tail, type] of tails) {
    const cs = buildCallsign(tail, type);
    for (const realism of ["guided", "real"]) {
      for (const m of MISSION_CATALOG) {
        for (const landingType of ["full_stop", "touch_and_go"]) {
          verifyMissionMeta(m, cs, realism, { landingType });
        }
      }
    }
  }

  const csRand = buildCallsign("N831FW", "Skyhawk");
  for (let i = 0; i < 20; i++) {
    const scope = i % 3 === 0 ? "towered" : i % 3 === 1 ? "nontowered" : "any";
    const rm = generateRandomMission(scope);
    for (const landingType of ["full_stop", "touch_and_go"]) {
      verifyMissionMeta(rm, csRand, i % 2 === 0 ? "guided" : "real", { landingType });
    }
  }
  assert.equal(HINT_IMPERFECT.length, 0, `Hints must score a flawless 100%:\n${[...new Set(HINT_IMPERFECT)].slice(0, 12).join("\n")}`);
});

test("strict 100%: missing closing 'Squawk Field' or landing intent can never be perfect", () => {
  const cs = buildCallsign("N831FW", "Skyhawk");
  const w = { atisCode: "M", atisWord: "Mike", altimeter: "30.05", windDir: 300, windSpd: 9 };
  const ctx = { callsign: cs, weather: w, airport: AIRPORTS.KSQF, abbrevAllowed: false };
  const run = MISSION_CATALOG.find((x) => x.id === "sqf-inbound").build(cs, w, "guided", { landingType: "full_stop" });
  const base = run.steps.find((s) => s.id === "ctaf-base");
  assert.ok(base, "ctaf-base exists");

  const full = evaluateTransmission(base.hint, base.evalSpec, ctx);
  assert.equal(full.perfect, true, `hint should be perfect: ${base.hint} -> ${full.summary}`);

  const noClose = evaluateTransmission(base.hint.replace(/,?\s*Squawk Field\.?\s*$/i, ""), base.evalSpec, ctx);
  assert.equal(noClose.perfect, false);
  assert.ok(noClose.score < 100, `score ${noClose.score}`);
  assert.ok(noClose.checklist.some((c) => c.label === "Closing (Squawk Field)" && !c.ok), JSON.stringify(noClose.checklist));

  const noIntent = evaluateTransmission(base.hint.replace(/,?\s*full stop/i, ""), base.evalSpec, ctx);
  assert.equal(noIntent.perfect, false);
  assert.ok(noIntent.score < 100, `score ${noIntent.score}`);
  assert.ok(noIntent.checklist.some((c) => c.label === "Full stop" && !c.ok), JSON.stringify(noIntent.checklist));
});

test("pattern calls are prompted at the START of each turn; touch-and-go flies the full circuit", () => {
  const cs = buildCallsign("N831FW", "Skyhawk");
  const w = randomWeather("KSQF");
  const lastNode = (step) => {
    const ch = (step.choices || []).find((c) => c.correct);
    return ch && ch.path ? ch.path[ch.path.length - 1] : null;
  };
  for (const landingType of ["full_stop", "touch_and_go"]) {
    const run = MISSION_CATALOG.find((x) => x.id === "sqf-inbound").build(cs, w, "guided", { landingType });
    const iBase = run.steps.findIndex((s) => s.id === "ctaf-base");
    const iFinal = run.steps.findIndex((s) => s.id === "ctaf-final");
    assert.equal(lastNode(run.steps[iBase - 1]), "dw_30_ext", "base call begins at the base turn");
    assert.equal(lastNode(run.steps[iFinal - 1]), "base_30", "final call begins at the final turn");
    if (landingType === "touch_and_go") {
      const ids = run.steps.map((s) => s.id);
      assert.ok(ids.includes("ctaf-tng-crosswind") && ids.includes("ctaf-tng-dw"), ids.join(","));
      const tng = run.steps.find((s) => s.id === "ctaf-tng-runway");
      const path = tng.choices.find((c) => c.correct).path;
      for (const n of ["rwy_30_td", "rwy_30_rot", "upwind_30"]) assert.ok(path.includes(n), `T&G path includes ${n}`);
    }
  }
});

if (!process.exitCode) {
  console.log(`radio-unit: ${passed} test suites passed (${MISSION_CATALOG.length} KSQR/KSQF curated + 20 random flights verified).`);
}
