// Unit & integrity tests for Squawk School Radio Trainer (/radio/).
// Verifies callsign formatting, strict altitude & callsign checks, mandatory readbacks,
// real-world slang, bad-habit coaching, all 7 curated missions, and dynamic Random Flight Generator.

import assert from "node:assert/strict";
import { AIRPORTS, randomWeather } from "../radio/data/airports.js";
import { MISSION_CATALOG, generateRandomMission } from "../radio/data/missions.js";
import { buildCallsign, randomTail, sanitizeTail, speakFreq } from "../radio/js/callsign.js";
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

test("slang frequency formatting", () => {
  assert.equal(speakFreq("119.1", { slang: false }), "one one niner point one");
  assert.equal(speakFreq("119.1", { slang: true }), "nineteen one");
  assert.equal(speakFreq("121.9", { slang: true, groundShort: true }), "point niner");
});

test("strict altitude & callsign enforcement on inbound calls", () => {
  const cs = buildCallsign("N831FW", "Skyhawk");
  const w = { atisCode: "M", atisWord: "Mike", altimeter: "30.05", windDir: 320, windSpd: 11 };
  const m = MISSION_CATALOG.find((x) => x.id === "kcdc-inbound");
  const run = m.build(cs, w, "guided");
  const step10 = run.steps.find((s) => s.id === "ctaf-10mi");

  // Missing altitude -> MUST NOT pass!
  const noAlt = evaluateTransmission(
    "Cedar Creek traffic, Skyhawk 831FW, 10 miles south, inbound left downwind Runway 32, Cedar Creek",
    step10.evalSpec,
    { callsign: cs, weather: w, airport: AIRPORTS.KCDC, abbrevAllowed: false }
  );
  assert.equal(noAlt.passed, false);
  assert.ok(noAlt.missingCritical.some((x) => x.includes("Altitude")));

  // Missing callsign -> MUST NOT pass!
  const noCs = evaluateTransmission(
    "Cedar Creek traffic, 10 miles south at 3,000, inbound left downwind Runway 32, Cedar Creek",
    step10.evalSpec,
    { callsign: cs, weather: w, airport: AIRPORTS.KCDC, abbrevAllowed: false }
  );
  assert.equal(noCs.passed, false);
  assert.ok(noCs.missingCritical.some((x) => x.includes("Callsign")));

  // Spoken altitude ("three thousand") + spoken callsign ("eight three one foxtrot whiskey") -> PASS 100%!
  const goodSpoken = evaluateTransmission(
    "Cedar Creek traffic, Skyhawk eight three one foxtrot whiskey, ten miles south at three thousand, inbound left downwind runway three two, Cedar Creek",
    step10.evalSpec,
    { callsign: cs, weather: w, airport: AIRPORTS.KCDC, abbrevAllowed: false }
  );
  assert.equal(goodSpoken.passed, true);
  assert.equal(goodSpoken.perfect, true);
  assert.equal(goodSpoken.score, 100);

  // Spoken "thirty five hundred" matches 3500 on KSQK arrival!
  const mArr = MISSION_CATALOG.find((x) => x.id === "ksqk-arrival").build(cs, w, "guided");
  const inTwr = mArr.steps.find((s) => s.id === "inbound-tower");
  const good3500 = evaluateTransmission(
    "Squawk Tower, Skyhawk eight thirty one foxtrot whiskey, ten miles east at thirty five hundred with information mike, inbound full stop",
    inTwr.evalSpec,
    { callsign: cs, weather: w, airport: AIRPORTS.KSQK, abbrevAllowed: false }
  );
  assert.equal(good3500.passed, true);
});

test("mandatory hold-short readback enforcement", () => {
  const cs = buildCallsign("N738KT", "Skyhawk");
  const w = randomWeather("KSQK");
  const m = MISSION_CATALOG.find((x) => x.id === "ksqk-holdshort-hs1");
  const run = m.build(cs, w, "real");
  const hsStep = run.steps.find((s) => s.id === "readback-hs18");

  const bad = evaluateTransmission("Runway 27 via Alpha, Skyhawk 8KT", hsStep.evalSpec, {
    callsign: cs, weather: w, airport: AIRPORTS.KSQK, abbrevAllowed: true,
  });
  assert.equal(bad.passed, false);
  assert.equal(bad.needsReadback, true);

  const good = evaluateTransmission("Runway two seven via alpha, hold short of runway one eight, Skyhawk eight kilo tango", hsStep.evalSpec, {
    callsign: cs, weather: w, airport: AIRPORTS.KSQK, abbrevAllowed: true,
  });
  assert.equal(good.passed, true);
  assert.equal(good.needsReadback, false);
});

test("real-world slang acceptance & bad-habit coaching", () => {
  const cs = buildCallsign("N172SP", "Skyhawk");
  const w = { atisCode: "B", atisWord: "Bravo", altimeter: "30.02", windDir: 270, windSpd: 9 };

  const mArr = MISSION_CATALOG.find((x) => x.id === "ksqk-arrival").build(cs, w, "real");
  const p9 = mArr.steps.find((s) => s.id === "readback-point-niner");
  const resP9 = evaluateTransmission("Ground point niner, Skyhawk 2SP", p9.evalSpec, {
    callsign: cs, weather: w, airport: AIRPORTS.KSQK, abbrevAllowed: true,
  });
  assert.equal(resP9.passed, true);

  const mDep = MISSION_CATALOG.find((x) => x.id === "ksqk-cold-dep").build(cs, w, "guided");
  const gnd = mDep.steps.find((s) => s.id === "call-ground");
  const resNums = evaluateTransmission("Squawk Ground, Skyhawk 172SP, at the FBO ramp with the numbers, ready to taxi west", gnd.evalSpec, {
    callsign: cs, weather: w, airport: AIRPORTS.KSQK, abbrevAllowed: false,
  });
  assert.equal(resNums.passed, false);
  assert.ok(resNums.polishTips.some((t) => t.includes("with the numbers")));

  const mKcdc = MISSION_CATALOG.find((x) => x.id === "kcdc-inbound").build(cs, w, "guided");
  const clr = mKcdc.steps.find((s) => s.id === "ctaf-clear");
  const resAct = evaluateTransmission("Cedar Creek traffic, Skyhawk 2SP, clear of the active, Cedar Creek", clr.evalSpec, {
    callsign: cs, weather: w, airport: AIRPORTS.KCDC, abbrevAllowed: true,
  });
  assert.ok(resAct.polishTips.some((t) => t.includes("the active")));
});

function verifyMissionMeta(meta, cs, realism) {
  const ap = AIRPORTS[meta.airportId];
  assert.ok(ap, `Airport ${meta.airportId} exists`);
  const w = randomWeather(meta.airportId);
  const run = meta.build(cs, w, realism);
  assert.ok(ap.nodes[run.startNode], `${meta.id}: startNode ${run.startNode} exists`);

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
        if (ch.path) {
          for (const nid of ch.path) {
            assert.ok(ap.nodes[nid], `${meta.id}/${step.id}: path node ${nid} exists`);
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
      if (step.atcReply?.setsAbbrev) abbrevAllowed = true;
    }
  }
}

test("v4 AIM spoken checklist order, calibrated 10 NM distances, tower position & frozen traffic", () => {
  const cs = buildCallsign("N831FW", "Skyhawk");
  const w = { atisCode: "M", atisWord: "Mike", altimeter: "30.05", windDir: 320, windSpd: 11 };
  const m = MISSION_CATALOG.find((x) => x.id === "kcdc-inbound");
  const run = m.build(cs, w, "guided");
  const step10 = run.steps.find((s) => s.id === "ctaf-10mi");

  const res = evaluateTransmission(
    "Cedar Creek traffic, Skyhawk 831FW, 10 miles south at 3,000, inbound left downwind Runway 32, Cedar Creek",
    step10.evalSpec,
    { callsign: cs, weather: w, airport: AIRPORTS.KCDC, abbrevAllowed: false }
  );
  const labels = res.checklist.map((c) => c.label);
  const idxFac = labels.findIndex((l) => l.includes("Cedar Creek"));
  const idxCs = labels.findIndex((l) => l.includes("Callsign"));
  const idxPos = labels.findIndex((l) => l.includes("Position"));
  const idxAlt = labels.findIndex((l) => l.includes("Altitude"));
  const idxRwy = labels.findIndex((l) => l.includes("Runway"));
  assert.ok(idxFac < idxCs && idxCs < idxPos && idxPos < idxAlt && idxAlt < idxRwy, `Checklist out of spoken order: ${labels.join(" | ")}`);

  // Realistic calibrated distances & KSQK tower position for speaker focus camera
  assert.equal(AIRPORTS.KSQK.nodes.inbound_e.distNm, 10.0);
  assert.equal(AIRPORTS.KCDC.nodes.inbound_s.distNm, 10.0);
  assert.equal(AIRPORTS.KCDC.nodes.inbound_n.distNm, 8.0);
  assert.ok(AIRPORTS.KSQK.towerPos && AIRPORTS.KSQK.towerPos.y > 10);

  // All traffic entries must be frozen (no continuous speed drifting)
  for (const mm of MISSION_CATALOG) {
    const r = mm.build(cs, w, "guided");
    for (const t of r.initialTraffic || []) {
      assert.equal(t.speed, undefined, `${mm.id}: traffic "${t.label}" should be frozen (no speed)`);
    }
  }
});

test("all curated missions + 20 generated random flights pass end-to-end integrity", () => {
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
        verifyMissionMeta(m, cs, realism);
      }
    }
  }

  const csRand = buildCallsign("N831FW", "Skyhawk");
  for (let i = 0; i < 20; i++) {
    const scope = i % 3 === 0 ? "towered" : i % 3 === 1 ? "nontowered" : "any";
    const rm = generateRandomMission(scope);
    verifyMissionMeta(rm, csRand, i % 2 === 0 ? "guided" : "real");
  }
});

if (!process.exitCode) {
  console.log(`radio-unit: ${passed} test suites passed (${MISSION_CATALOG.length} curated + 20 random flights verified).`);
}
